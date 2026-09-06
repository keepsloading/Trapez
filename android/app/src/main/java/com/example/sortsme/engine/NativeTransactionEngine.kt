package com.example.sortsme.engine

import android.content.Context
import android.service.notification.StatusBarNotification
import com.example.sortsme.db.SortsMeDbHelper
import org.json.JSONObject
import java.security.MessageDigest
import java.util.UUID
import java.util.regex.Pattern

object NativeTransactionEngine {

    /**
     * Ingests a raw notification from the Android NotificationListenerService.
     * Works when Sorts Me app is in foreground, background, or closed.
     */
    fun ingestStatusBarNotification(sbn: StatusBarNotification, context: Context): Boolean {
        val extras = sbn.notification.extras
        val title = extras.getCharSequence("android.title")?.toString() ?: ""
        val text = extras.getCharSequence("android.text")?.toString() ?: ""
        val subtext = extras.getCharSequence("android.subText")?.toString() ?: ""
        val packageName = sbn.packageName ?: ""
        val postedTime = sbn.postTime
        val notificationKey = sbn.key ?: UUID.randomUUID().toString()

        return processNotification(
            packageName = packageName,
            notificationKey = notificationKey,
            title = title,
            text = text,
            subtext = subtext,
            postedTime = postedTime,
            context = context
        )
    }

    fun processNotification(
        packageName: String,
        notificationKey: String,
        title: String,
        text: String,
        subtext: String,
        postedTime: Long,
        context: Context
    ): Boolean {
        val combined = "$title $text $subtext".trim()
        if (combined.isBlank() || isPromotionalOrSpam(combined)) {
            return false
        }

        val db = SortsMeDbHelper.getInstance(context)

        // 1. Content Hash & Notification Key Idempotency (detect recurring/repeated alerts)
        val cleanText = combined.lowercase().replace("\\s+".toRegex(), " ")
        val contentHash = sha256("$packageName|$cleanText")
        if (db.hasRawNotificationWithHash(contentHash)) {
            return false // Exact recurring notification ignored
        }
        if (notificationKey.isNotBlank() && db.hasRawNotificationWithKey(notificationKey)) {
            return false // Recurring update to same notification key ignored
        }

        val rawId = "raw_${System.currentTimeMillis()}_${UUID.randomUUID().toString().take(6)}"

        val defaultCurrency = db.getSettings().optString("currency", "INR")

        // 2. Parse candidate
        val candidate = parseCandidate(packageName, combined, postedTime, defaultCurrency)
        if (candidate == null) {
            db.insertRawNotification(
                id = rawId,
                packageName = packageName,
                notificationKey = notificationKey,
                title = title,
                text = text,
                subtext = subtext,
                postedTime = postedTime,
                receivedTime = System.currentTimeMillis(),
                contentHash = contentHash,
                status = "unparsed_or_spam"
            )
            return false
        }

        // 3. Deduplication Check (UPI Reference ID within 48h, exact merchant within 3h, or fuzzy 45-min window)
        val refId = if (candidate.has("referenceId") && !candidate.isNull("referenceId")) candidate.getString("referenceId") else null
        val existingDuplicate = db.findDuplicateTransaction(
            referenceId = refId,
            amount = candidate.getLong("amount"),
            direction = candidate.getString("direction"),
            merchant = candidate.optString("merchant", null),
            timestamp = candidate.getLong("timestamp")
        )

        if (existingDuplicate != null) {
            // Merge richer metadata if existing was generic bank notification
            val existingMerchant = existingDuplicate.getString("merchant")
            val candidateMerchant = candidate.getString("merchant")

            if ((existingMerchant.contains("Bank", true) || existingMerchant.contains("Payment", true)) &&
                !candidateMerchant.contains("Bank", true)
            ) {
                existingDuplicate.put("merchant", candidateMerchant)
                existingDuplicate.put("category", resolveCategory(candidateMerchant, candidate.getString("type")))
            }

            if (!existingDuplicate.has("referenceId") && candidate.has("referenceId")) {
                existingDuplicate.put("referenceId", candidate.getString("referenceId"))
            }

            existingDuplicate.put("updatedAt", System.currentTimeMillis())
            db.saveTransaction(existingDuplicate)

            db.insertRawNotification(
                id = rawId,
                packageName = packageName,
                notificationKey = notificationKey,
                title = title,
                text = text,
                subtext = subtext,
                postedTime = postedTime,
                receivedTime = System.currentTimeMillis(),
                contentHash = contentHash,
                status = "merged_duplicate"
            )
            return true
        }

        // 4. Create New Ledger Transaction
        val txnId = "txn_${System.currentTimeMillis()}_${UUID.randomUUID().toString().take(6)}"
        val normalizedMerchant = normalizeMerchant(candidate.getString("merchant"))
        val category = resolveCategory(normalizedMerchant, candidate.getString("type"))

        val txn = JSONObject().apply {
            put("id", txnId)
            put("idempotencyKey", "idemp_${candidate.optString("referenceId", contentHash)}")
            put("source", candidate.getString("source"))
            put("sourcePackage", packageName)
            put("direction", candidate.getString("direction"))
            put("type", candidate.getString("type"))
            put("amount", candidate.getLong("amount"))
            put("currency", candidate.optString("currency", "INR"))
            put("paymentMethod", candidate.optString("paymentMethod", "other"))
            put("merchant", normalizedMerchant)
            put("category", category)
            put("transactionTimestamp", candidate.getLong("timestamp"))
            put("detectionTimestamp", System.currentTimeMillis())
            put("referenceId", if (candidate.has("referenceId") && !candidate.isNull("referenceId")) candidate.getString("referenceId") else JSONObject.NULL)
            put("accountHint", if (candidate.has("accountHint") && !candidate.isNull("accountHint")) candidate.getString("accountHint") else JSONObject.NULL)
            put("confidence", candidate.optString("confidence", "high"))
            put("status", "confirmed")
            put("rawNotificationId", rawId)
            put("createdAt", System.currentTimeMillis())
            put("updatedAt", System.currentTimeMillis())
            put("isRecurring", isRecurringMerchant(normalizedMerchant))
            put("notes", text)
        }

        db.saveTransaction(txn)

        // Check if daily budget is exceeded and trigger notification
        if (candidate.getString("direction") == "debit" && candidate.getString("type") == "expense") {
            BudgetAlertHelper.checkAndTriggerBudgetAlert(context)
        }

        db.insertRawNotification(
            id = rawId,
            packageName = packageName,
            notificationKey = notificationKey,
            title = title,
            text = text,
            subtext = subtext,
            postedTime = postedTime,
            receivedTime = System.currentTimeMillis(),
            contentHash = contentHash,
            status = "processed"
        )

        return true
    }

    // ------------------------------------------------------------------------
    // Parsers
    // ------------------------------------------------------------------------
    private fun parseCandidate(packageName: String, text: String, postedTime: Long, defaultCurrency: String = "INR"): JSONObject? {
        val amount = parseAmountToPaise(text) ?: return null

        val isCredit = Pattern.compile("received|credited|deposited|refund|cashback", Pattern.CASE_INSENSITIVE).matcher(text).find()
        val isBillPayment = Pattern.compile("credit card bill|card bill|towards your .* card", Pattern.CASE_INSENSITIVE).matcher(text).find()
        val isAtm = Pattern.compile("atm|cash withdraw", Pattern.CASE_INSENSITIVE).matcher(text).find()

        val direction = if (isCredit) "credit" else "debit"
        val type = when {
            isAtm || isBillPayment -> "transfer"
            isCredit -> "income"
            else -> "expense"
        }

        val refId = extractReferenceId(text)
        val acctHint = extractAccountHint(text)

        val currency = when {
            Pattern.compile("\\$|\\busd\\b", Pattern.CASE_INSENSITIVE).matcher(text).find() -> "USD"
            Pattern.compile("€|\\beur\\b", Pattern.CASE_INSENSITIVE).matcher(text).find() -> "EUR"
            Pattern.compile("£|\\bgbp\\b", Pattern.CASE_INSENSITIVE).matcher(text).find() -> "GBP"
            Pattern.compile("₹|\\brs\\.?|\\binr\\b", Pattern.CASE_INSENSITIVE).matcher(text).find() -> "INR"
            else -> defaultCurrency
        }

        val lowerPkg = packageName.lowercase()
        val isUpiDetected = lowerPkg.contains("nbu.paisa") ||
                lowerPkg.contains("phonepe") ||
                lowerPkg.contains("paytm") ||
                lowerPkg.contains("bhim") ||
                lowerPkg.contains("npci.upiapp") ||
                lowerPkg.contains("dreamplug") ||
                lowerPkg.contains("jupiter") ||
                lowerPkg.contains("epifi") ||
                lowerPkg.contains("mobikwik") ||
                lowerPkg.contains("freecharge") ||
                lowerPkg.contains("sbi.upi") ||
                lowerPkg.contains("upi") ||
                (refId != null && refId.length == 12) ||
                Pattern.compile("\\b(?:upi|vpa|bhim|gpay|phonepe|paytm)\\b", Pattern.CASE_INSENSITIVE).matcher(text).find() ||
                Pattern.compile("@[a-zA-Z0-9._-]+").matcher(text).find() ||
                Pattern.compile("(?:via|using|through|towards|to|info:?)\\s*upi", Pattern.CASE_INSENSITIVE).matcher(text).find() ||
                Pattern.compile("upi\\s*(?:ref|rrn|txn|id|#)", Pattern.CASE_INSENSITIVE).matcher(text).find()

        val paymentMethod = when {
            isUpiDetected -> "upi"
            isAtm -> "atm"
            Pattern.compile("credit card|debit card|card ending|visa|mastercard|amex|rupay|card\\s*(?:no\\.?)?\\s*[*xX-]*\\d{4}", Pattern.CASE_INSENSITIVE).matcher(text).find() -> "card"
            Pattern.compile("netbanking|net banking|neft|rtgs|imps", Pattern.CASE_INSENSITIVE).matcher(text).find() -> "netbanking"
            Pattern.compile("wallet|apple cash", Pattern.CASE_INSENSITIVE).matcher(text).find() -> "wallet"
            else -> "other"
        }

        var merchant = "Payment"
        var source = "Android Notification"

        when {
            packageName.contains("nbu.paisa", true) -> {
                source = "Google Pay"
                merchant = extractMerchant(text, "paid\\s*(?:₹|rs\\.?|inr)?\\s*[\\d,.]*\\s*(?:to|at)\\s+([^.\\n\\r]+)")
                    ?: "Google Pay Payee"
            }
            packageName.contains("phonepe", true) -> {
                source = "PhonePe"
                merchant = extractMerchant(text, "(?:payment of\\s*)?(?:₹|rs\\.?|inr)?\\s*[\\d,.]*\\s*(?:to|at)\\s+([^.\\n\\r]+)")
                    ?: "PhonePe Merchant"
            }
            packageName.contains("paytm", true) -> {
                source = "Paytm"
                merchant = extractMerchant(text, "(?:paid|sent)\\s*(?:₹|rs\\.?|inr)?\\s*[\\d,.]*\\s*(?:to|at|for)\\s+([^.\\n\\r]+)")
                    ?: "Paytm Merchant"
            }
            packageName.contains("dreamplug", true) -> {
                source = "CRED"
                merchant = if (isBillPayment) "Credit Card Bill" else extractMerchant(text, "(?:at|to)\\s+([^.\\n\\r]+)") ?: "CRED"
            }
            isAtm -> {
                source = "Bank ATM"
                merchant = "ATM Cash Withdrawal"
            }
            else -> {
                // Bank SMS or Generic Fallback
                source = "Bank"
                merchant = extractMerchant(text, "(?:to\\s+(?:vpa\\s+)?|info:?\\s*upi/[0-9]+/|at\\s+)([A-Za-z0-9._\\s-]+?)(?:@|\\s+on|\\.|\\bref\\b)")
                    ?: extractMerchant(text, "(?:to|at|for)\\s+([A-Za-z0-9\\s.&'-]{3,25})")
                    ?: "Bank Account"
            }
        }

        return JSONObject().apply {
            put("amount", amount)
            put("currency", currency)
            put("paymentMethod", paymentMethod)
            put("direction", direction)
            put("type", type)
            put("merchant", merchant)
            put("source", source)
            put("timestamp", postedTime)
            put("referenceId", refId)
            put("accountHint", acctHint)
            put("confidence", if (refId != null) "high" else "medium")
        }
    }

    private fun parseAmountToPaise(text: String): Long? {
        val p = Pattern.compile("(?:₹|rs\\.?|inr|\\$|usd|€|eur|£|gbp)\\s*([\\d,]+(?:\\.\\d{1,2})?)", Pattern.CASE_INSENSITIVE)
        val m = p.matcher(text)
        if (m.find()) {
            val numStr = m.group(1)?.replace(",", "") ?: return null
            val d = numStr.toDoubleOrNull() ?: return null
            if (d > 0) return Math.round(d * 100)
        }
        val p2 = Pattern.compile("([\\d,]+(?:\\.\\d{1,2})?)\\s*(?:₹|rs\\.?|inr|\\$|usd|€|eur|£|gbp)", Pattern.CASE_INSENSITIVE)
        val m2 = p2.matcher(text)
        if (m2.find()) {
            val numStr = m2.group(1)?.replace(",", "") ?: return null
            val d = numStr.toDoubleOrNull() ?: return null
            if (d > 0) return Math.round(d * 100)
        }
        return null
    }

    private fun extractReferenceId(text: String): String? {
        // Standard 12-digit UPI reference number
        val p = Pattern.compile("(?:upi\\s*(?:ref|rrn|txn)?(?:\\s*(?:no|id|#))?[:/\\s]+)(\\d{12})", Pattern.CASE_INSENSITIVE)
        val m = p.matcher(text)
        if (m.find()) return m.group(1)

        val p2 = Pattern.compile("\\b(\\d{12})\\b")
        val m2 = p2.matcher(text)
        if (m2.find()) return m2.group(1)

        return null
    }

    private fun extractAccountHint(text: String): String? {
        val p = Pattern.compile("(?:a/c|acct|account|card|ending)\\s*(?:no\\.?)?\\s*[*xX-]*(\\d{4})", Pattern.CASE_INSENSITIVE)
        val m = p.matcher(text)
        if (m.find()) return "**${m.group(1)}"
        return null
    }

    private fun extractMerchant(text: String, patternStr: String): String? {
        val p = Pattern.compile(patternStr, Pattern.CASE_INSENSITIVE)
        val m = p.matcher(text)
        if (m.find()) {
            var raw = m.group(1)?.trim() ?: return null
            raw = raw.split(Pattern.compile("(?:using|with|via|upi ref|ref no|\\.|\\bon\\b|successful)", Pattern.CASE_INSENSITIVE))[0].trim()
            if (raw.isNotBlank()) return raw
        }
        return null
    }

    fun normalizeMerchant(raw: String): String {
        var c = raw.replace(Regex("@[a-zA-Z0-9._-]+$"), "")
        c = c.replace(Regex("(?i)\\b(pvt\\.?|ltd\\.?|private limited|llp|inc\\.?|technologies|services|payments?|india)\\b"), "")
        c = c.replace(Regex("[-_.*#/]"), " ").replace(Regex("\\s+"), " ").trim()

        val lower = c.lowercase()
        return when {
            lower.contains("swiggy") -> if (lower.contains("instamart")) "Swiggy Instamart" else "Swiggy"
            lower.contains("zomato") -> "Zomato"
            lower.contains("blinkit") || lower.contains("grofers") -> "Blinkit"
            lower.contains("zepto") -> "Zepto"
            lower.contains("uber") -> "Uber"
            lower.contains("ola") -> "Ola"
            lower.contains("amazon") -> "Amazon"
            lower.contains("flipkart") -> "Flipkart"
            lower.contains("netflix") -> "Netflix"
            lower.contains("spotify") -> "Spotify"
            lower.contains("starbucks") -> "Starbucks"
            lower.contains("dmart") -> "DMart"
            lower.contains("chai point") -> "Chai Point"
            lower.contains("blue tokai") -> "Blue Tokai"
            lower.contains("ritual coffee") -> "Ritual Coffee"
            lower.contains("whole foods") -> "Whole Foods Market"
            lower.contains("metro transit") || lower.contains("metro") -> "Metro Transit"
            else -> {
                if (c.isBlank()) "Payee" else c.split(" ").joinToString(" ") { it.replaceFirstChar { char -> char.uppercase() } }
            }
        }
    }

    fun resolveCategory(merchant: String, type: String): String {
        if (type.equals("income", true)) return "Income"
        if (type.equals("transfer", true)) return "Transfer"

        val lower = merchant.lowercase()
        return when {
            lower.contains("swiggy") || lower.contains("zomato") || lower.contains("starbucks") ||
            lower.contains("coffee") || lower.contains("tea") || lower.contains("chai") ||
            lower.contains("cafe") || lower.contains("mcdonald") || lower.contains("food") -> "Food"

            lower.contains("uber") || lower.contains("ola") || lower.contains("rapido") ||
            lower.contains("metro") || lower.contains("transit") || lower.contains("fuel") ||
            lower.contains("petrol") || lower.contains("flight") || lower.contains("railway") -> "Travel"

            lower.contains("blinkit") || lower.contains("zepto") || lower.contains("dmart") ||
            lower.contains("instamart") || lower.contains("grocery") || lower.contains("market") -> "Groceries"

            lower.contains("amazon") || lower.contains("flipkart") || lower.contains("myntra") ||
            lower.contains("store") || lower.contains("shopping") || lower.contains("books") -> "Shopping"

            lower.contains("netflix") || lower.contains("spotify") || lower.contains("cinema") ||
            lower.contains("movie") || lower.contains("entertainment") || lower.contains("hotstar") -> "Entertainment"

            lower.contains("airtel") || lower.contains("jio") || lower.contains("bill") ||
            lower.contains("recharge") || lower.contains("electricity") || lower.contains("utility") -> "Bills"

            else -> "General"
        }
    }

    private fun isRecurringMerchant(merchant: String): Boolean {
        val lower = merchant.lowercase()
        return lower.contains("netflix") || lower.contains("spotify") || lower.contains("hotstar") ||
               lower.contains("youtube") || lower.contains("airtel") || lower.contains("jio") ||
               lower.contains("gym") || lower.contains("sip")
    }

    private fun isPromotionalOrSpam(text: String): Boolean {
        val lower = text.lowercase()
        val spam = listOf(
            "cashback offer", "win up to", "scratch card", "get flat", "discount on",
            "recharge now", "spin to win", "exclusive offer", "pre-approved",
            "apply for credit card", "loan approved", "hurry! offer ends",
            "reminder: your payment is due", "bill is generated", "complete your kyc"
        )
        return spam.any { lower.contains(it) }
    }

    private fun sha256(input: String): String {
        val bytes = MessageDigest.getInstance("SHA-256").digest(input.toByteArray())
        return bytes.joinToString("") { "%02x".format(it) }
    }
}
