package com.example.sortsme.bridge

import android.app.Activity
import android.content.ComponentName
import android.content.Intent
import android.provider.Settings
import android.webkit.JavascriptInterface
import com.example.sortsme.SortsMeNotificationListener
import com.example.sortsme.db.SortsMeDbHelper
import com.example.sortsme.engine.NativeTransactionEngine
import org.json.JSONArray
import org.json.JSONObject
import java.util.Calendar

class AndroidSortsMeBridge(private val activity: Activity) {

    private val db = SortsMeDbHelper.getInstance(activity)

    @JavascriptInterface
    fun getSettings(): String {
        return db.getSettings().toString()
    }

    @JavascriptInterface
    fun updateSettings(json: String): String {
        val partial = JSONObject(json)
        return db.updateSettings(partial).toString()
    }

    @JavascriptInterface
    fun getBalanceSummary(): String {
        val settings = db.getSettings()
        val startingBalance = settings.optLong("startingBalance", 65000L)
        val allTxns = db.getAllTransactions()

        var totalIncome = 0L
        var totalExpense = 0L
        var totalTransfers = 0L

        for (i in 0 until allTxns.length()) {
            val txn = allTxns.getJSONObject(i)
            val type = txn.optString("type", "expense")
            val amount = txn.optLong("amount", 0L)

            when (type.lowercase()) {
                "income" -> totalIncome += amount
                "expense" -> totalExpense += amount
                "transfer" -> totalTransfers += amount
            }
        }

        val currentBalance = startingBalance + totalIncome - totalExpense

        return JSONObject().apply {
            put("startingBalancePaise", startingBalance)
            put("totalIncomePaise", totalIncome)
            put("totalExpensePaise", totalExpense)
            put("totalTransfersPaise", totalTransfers)
            put("currentBalancePaise", currentBalance)
        }.toString()
    }

    @JavascriptInterface
    fun getTodaySummary(dateTimestamp: Long): String {
        val settings = db.getSettings()
        val dailyBudget = settings.optLong("dailyBudget", 8000L)

        val cal = Calendar.getInstance()
        if (dateTimestamp > 0) {
            cal.timeInMillis = dateTimestamp
        }
        cal.set(Calendar.HOUR_OF_DAY, 0)
        cal.set(Calendar.MINUTE, 0)
        cal.set(Calendar.SECOND, 0)
        cal.set(Calendar.MILLISECOND, 0)
        val startOfDay = cal.timeInMillis

        cal.set(Calendar.HOUR_OF_DAY, 23)
        cal.set(Calendar.MINUTE, 59)
        cal.set(Calendar.SECOND, 59)
        cal.set(Calendar.MILLISECOND, 999)
        val endOfDay = cal.timeInMillis

        val allTxns = db.getAllTransactions()
        var spent = 0L
        var income = 0L
        var count = 0

        for (i in 0 until allTxns.length()) {
            val txn = allTxns.getJSONObject(i)
            val ts = txn.optLong("transactionTimestamp", 0L)
            if (ts in startOfDay..endOfDay) {
                count++
                val type = txn.optString("type", "expense")
                val amount = txn.optLong("amount", 0L)
                if (type.equals("expense", true)) spent += amount
                if (type.equals("income", true)) income += amount
            }
        }

        // Check for manual spent today override if today
        val isToday = Math.abs(System.currentTimeMillis() - dateTimestamp) < 86400000L
        val spentTodayOverride = if (settings.has("spentTodayOverride")) settings.getLong("spentTodayOverride") else null
        val finalSpent = if (isToday && spentTodayOverride != null) spentTodayOverride else spent

        val remaining = Math.max(dailyBudget - finalSpent, 0L)
        val progress = if (dailyBudget > 0) Math.min(Math.max(remaining.toDouble() / dailyBudget.toDouble(), 0.0), 1.0) else 0.0

        return JSONObject().apply {
            put("spentPaise", finalSpent)
            put("incomePaise", income)
            put("budgetPaise", dailyBudget)
            put("remainingPaise", remaining)
            put("progress", progress)
            put("budgetExceeded", finalSpent > dailyBudget)
            put("transactionsCount", count)
        }.toString()
    }

    @JavascriptInterface
    fun getTransactions(jsonOptions: String): String {
        val options = if (jsonOptions.isNotBlank()) JSONObject(jsonOptions) else JSONObject()
        val query = if (options.has("query") && !options.isNull("query")) options.getString("query") else null

        val categories = mutableListOf<String>()
        val catArray = options.optJSONArray("categories")
        if (catArray != null) {
            for (i in 0 until catArray.length()) categories.add(catArray.getString(i))
        }

        val types = mutableListOf<String>()
        val typeArray = options.optJSONArray("types")
        if (typeArray != null) {
            for (i in 0 until typeArray.length()) types.add(typeArray.getString(i))
        }

        val limit = options.optInt("limit", 200)
        val offset = options.optInt("offset", 0)

        return db.queryTransactions(query, categories, types, limit, offset).toString()
    }

    @JavascriptInterface
    fun recategorize(id: String, newCategory: String, applyToMerchant: Boolean) {
        val all = db.getAllTransactions()
        for (i in 0 until all.length()) {
            val txn = all.getJSONObject(i)
            if (txn.getString("id") == id) {
                txn.put("category", newCategory)
                txn.put("updatedAt", System.currentTimeMillis())
                db.saveTransaction(txn)
                break
            }
        }
    }

    @JavascriptInterface
    fun isNotificationPermissionGranted(): Boolean {
        val cn = ComponentName(activity, SortsMeNotificationListener::class.java)
        val flat = Settings.Secure.getString(activity.contentResolver, "enabled_notification_listeners")
        return flat != null && flat.contains(cn.flattenToString())
    }

    @JavascriptInterface
    fun requestNotificationPermission() {
        val intent = Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS)
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        activity.startActivity(intent)
    }

    @JavascriptInterface
    fun isDndPermissionGranted(): Boolean {
        val nm = activity.getSystemService(android.content.Context.NOTIFICATION_SERVICE) as? android.app.NotificationManager
        return nm?.isNotificationPolicyAccessGranted ?: false
    }

    @JavascriptInterface
    fun requestDndPermission() {
        try {
            val intent = Intent(Settings.ACTION_NOTIFICATION_POLICY_ACCESS_SETTINGS)
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            activity.startActivity(intent)
        } catch (e: Exception) {
            e.printStackTrace()
        }
    }

    @JavascriptInterface
    fun ingestNotification(jsonRaw: String): String {
        val raw = JSONObject(jsonRaw)
        val ingested = NativeTransactionEngine.processNotification(
            packageName = raw.getString("packageName"),
            notificationKey = raw.optString("notificationKey", ""),
            title = raw.optString("title", ""),
            text = raw.optString("text", ""),
            subtext = raw.optString("subtext", ""),
            postedTime = raw.optLong("postedTime", System.currentTimeMillis()),
            context = activity
        )
        return JSONObject().apply {
            put("success", ingested)
        }.toString()
    }

    @JavascriptInterface
    fun shareExport(content: String, filename: String, mimeType: String) {
        activity.runOnUiThread {
            try {
                val cacheDir = java.io.File(activity.cacheDir, "exports").apply { mkdirs() }
                val file = java.io.File(cacheDir, filename)
                file.writeText(content, Charsets.UTF_8)

                val uri: android.net.Uri = androidx.core.content.FileProvider.getUriForFile(
                    activity,
                    "${activity.packageName}.fileprovider",
                    file
                )

                val shareIntent = Intent(Intent.ACTION_SEND).apply {
                    type = mimeType
                    putExtra(Intent.EXTRA_STREAM, uri)
                    putExtra(Intent.EXTRA_SUBJECT, filename)
                    addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                }

                val chooser = Intent.createChooser(shareIntent, "Share or Copy Report")
                chooser.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                activity.startActivity(chooser)
            } catch (e: Exception) {
                e.printStackTrace()
                try {
                    val clipboard = activity.getSystemService(android.content.Context.CLIPBOARD_SERVICE) as android.content.ClipboardManager
                    val clip = android.content.ClipData.newPlainText(filename, content)
                    clipboard.setPrimaryClip(clip)
                    android.widget.Toast.makeText(activity, "Copied to clipboard", android.widget.Toast.LENGTH_SHORT).show()
                } catch (ce: Exception) {
                    ce.printStackTrace()
                }
            }
        }
    }
}
