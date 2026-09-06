package com.example.sortsme.db

import android.content.ContentValues
import android.content.Context
import android.database.sqlite.SQLiteDatabase
import android.database.sqlite.SQLiteOpenHelper
import org.json.JSONArray
import org.json.JSONObject

class SortsMeDbHelper private constructor(context: Context) :
    SQLiteOpenHelper(context.applicationContext, DATABASE_NAME, null, DATABASE_VERSION) {

    companion object {
        const val DATABASE_NAME = "sorts_me_ledger.db"
        const val DATABASE_VERSION = 1

        @Volatile
        private var instance: SortsMeDbHelper? = null

        fun getInstance(context: Context): SortsMeDbHelper {
            return instance ?: synchronized(this) {
                instance ?: SortsMeDbHelper(context).also { instance = it }
            }
        }
    }

    override fun onCreate(db: SQLiteDatabase) {
        // 1. Raw Notifications table
        db.execSQL(
            """
            CREATE TABLE raw_notifications (
                id TEXT PRIMARY KEY,
                package_name TEXT NOT NULL,
                notification_key TEXT,
                title TEXT,
                text TEXT,
                subtext TEXT,
                posted_time INTEGER NOT NULL,
                received_time INTEGER NOT NULL,
                content_hash TEXT NOT NULL,
                processing_status TEXT NOT NULL,
                parser_version INTEGER DEFAULT 1
            )
            """.trimIndent()
        )
        db.execSQL("CREATE INDEX idx_raw_content_hash ON raw_notifications(content_hash)")
        db.execSQL("CREATE INDEX idx_raw_posted_time ON raw_notifications(posted_time)")

        // 2. Transactions table
        db.execSQL(
            """
            CREATE TABLE transactions (
                id TEXT PRIMARY KEY,
                idempotency_key TEXT UNIQUE NOT NULL,
                source TEXT NOT NULL,
                source_package TEXT NOT NULL,
                direction TEXT NOT NULL,
                type TEXT NOT NULL,
                amount INTEGER NOT NULL,
                currency TEXT NOT NULL DEFAULT 'INR',
                merchant TEXT NOT NULL,
                category TEXT NOT NULL,
                transaction_timestamp INTEGER NOT NULL,
                detection_timestamp INTEGER NOT NULL,
                reference_id TEXT,
                account_hint TEXT,
                confidence TEXT NOT NULL,
                status TEXT NOT NULL DEFAULT 'confirmed',
                payment_method TEXT DEFAULT 'other',
                raw_notification_id TEXT,
                created_at INTEGER NOT NULL,
                updated_at INTEGER NOT NULL,
                is_recurring INTEGER DEFAULT 0,
                notes TEXT
            )
            """.trimIndent()
        )
        db.execSQL("CREATE INDEX idx_txn_timestamp ON transactions(transaction_timestamp DESC)")
        db.execSQL("CREATE INDEX idx_txn_reference ON transactions(reference_id)")
        db.execSQL("CREATE INDEX idx_txn_category ON transactions(category)")
        db.execSQL("CREATE INDEX idx_txn_type ON transactions(type)")
        db.execSQL("CREATE INDEX idx_txn_pm ON transactions(payment_method)")

        // 3. User Settings table
        db.execSQL(
            """
            CREATE TABLE settings (
                key TEXT PRIMARY KEY,
                value TEXT NOT NULL
            )
            """.trimIndent()
        )

        // 4. Category Rules table
        db.execSQL(
            """
            CREATE TABLE category_rules (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                merchant_pattern TEXT NOT NULL,
                category TEXT NOT NULL,
                user_created INTEGER DEFAULT 1,
                updated_at INTEGER NOT NULL
            )
            """.trimIndent()
        )

        // Seed default settings if empty
        val defaultSettings = JSONObject().apply {
            put("name", "")
            put("startingBalance", 0L)
            put("dailyBudget", 0L)
            put("onboardingCompleted", false)
            put("onboardingStep", 1)
            put("currency", "INR")
            put("notificationPermissionGranted", false)
        }
        val cv = ContentValues().apply {
            put("key", "user_settings")
            put("value", defaultSettings.toString())
        }
        db.insert("settings", null, cv)
    }

    override fun onUpgrade(db: SQLiteDatabase, oldVersion: Int, newVersion: Int) {
        // Schema migrations for future releases
    }

    override fun onOpen(db: SQLiteDatabase) {
        super.onOpen(db)
        try {
            db.execSQL("ALTER TABLE transactions ADD COLUMN payment_method TEXT DEFAULT 'other'")
        } catch (e: Exception) {
            // Column already exists
        }
        try {
            db.rawQuery("SELECT value FROM settings WHERE key = 'user_settings' LIMIT 1", null).use { cursor ->
                if (cursor.moveToFirst()) {
                    val s = JSONObject(cursor.getString(0))
                    if (!s.optBoolean("onboardingCompleted", false) && s.optString("name") == "John") {
                        s.put("name", "")
                        s.put("startingBalance", 0L)
                        val updateCv = ContentValues().apply {
                            put("key", "user_settings")
                            put("value", s.toString())
                        }
                        db.insertWithOnConflict("settings", null, updateCv, SQLiteDatabase.CONFLICT_REPLACE)
                    }
                }
            }
        } catch (e: Exception) {
            // Ignore
        }
    }

    // ------------------------------------------------------------------------
    // Raw Notifications Operations
    // ------------------------------------------------------------------------
    @Synchronized
    fun hasRawNotificationWithHash(hash: String): Boolean {
        readableDatabase.rawQuery("SELECT 1 FROM raw_notifications WHERE content_hash = ? LIMIT 1", arrayOf(hash)).use { cursor ->
            return cursor.moveToFirst()
        }
    }

    @Synchronized
    fun hasRawNotificationWithKey(key: String, withinMs: Long = 86400000L): Boolean {
        if (key.isBlank()) return false
        val cutoff = System.currentTimeMillis() - withinMs
        readableDatabase.rawQuery(
            "SELECT 1 FROM raw_notifications WHERE notification_key = ? AND received_time >= ? LIMIT 1",
            arrayOf(key, cutoff.toString())
        ).use { cursor ->
            return cursor.moveToFirst()
        }
    }

    @Synchronized
    fun insertRawNotification(
        id: String,
        packageName: String,
        notificationKey: String?,
        title: String?,
        text: String?,
        subtext: String?,
        postedTime: Long,
        receivedTime: Long,
        contentHash: String,
        status: String
    ) {
        val cv = ContentValues().apply {
            put("id", id)
            put("package_name", packageName)
            put("notification_key", notificationKey)
            put("title", title)
            put("text", text)
            put("subtext", subtext)
            put("posted_time", postedTime)
            put("received_time", receivedTime)
            put("content_hash", contentHash)
            put("processing_status", status)
            put("parser_version", 1)
        }
        writableDatabase.insertWithOnConflict("raw_notifications", null, cv, SQLiteDatabase.CONFLICT_REPLACE)
    }

    // ------------------------------------------------------------------------
    // Transactions Operations
    // ------------------------------------------------------------------------
    @Synchronized
    fun findDuplicateTransaction(
        referenceId: String?,
        amount: Long,
        direction: String,
        merchant: String? = null,
        timestamp: Long
    ): JSONObject? {
        val db = readableDatabase

        // 1. Match by Reference ID within 48 hours
        if (!referenceId.isNullOrBlank()) {
            val windowAgo = timestamp - 172800000L
            val windowAfter = timestamp + 172800000L
            db.rawQuery(
                """
                SELECT * FROM transactions 
                WHERE reference_id = ? AND transaction_timestamp BETWEEN ? AND ? 
                LIMIT 1
                """.trimIndent(),
                arrayOf(referenceId, windowAgo.toString(), windowAfter.toString())
            ).use { cursor ->
                if (cursor.moveToFirst()) {
                    return cursorRowToJson(cursor)
                }
            }
        }

        // 2. Match by exact Merchant and Amount within 3 hours
        if (!merchant.isNullOrBlank() && merchant != "Payment" && merchant != "Bank Account") {
            val threeHoursAgo = timestamp - 10800000L
            val threeHoursAfter = timestamp + 10800000L
            db.rawQuery(
                """
                SELECT * FROM transactions 
                WHERE amount = ? AND direction = ? AND merchant = ? AND transaction_timestamp BETWEEN ? AND ? 
                LIMIT 1
                """.trimIndent(),
                arrayOf(amount.toString(), direction, merchant, threeHoursAgo.toString(), threeHoursAfter.toString())
            ).use { cursor ->
                if (cursor.moveToFirst()) {
                    return cursorRowToJson(cursor)
                }
            }
        }

        // 3. Fuzzy Window Match (45 minutes, exact amount in paise, exact direction)
        val windowAgo = timestamp - 2700000L
        val windowAfter = timestamp + 2700000L
        db.rawQuery(
            """
            SELECT * FROM transactions 
            WHERE amount = ? AND direction = ? AND transaction_timestamp BETWEEN ? AND ? 
            LIMIT 1
            """.trimIndent(),
            arrayOf(amount.toString(), direction, windowAgo.toString(), windowAfter.toString())
        ).use { cursor ->
            if (cursor.moveToFirst()) {
                return cursorRowToJson(cursor)
            }
        }

        return null
    }

    @Synchronized
    fun saveTransaction(txn: JSONObject) {
        val cv = ContentValues().apply {
            put("id", txn.getString("id"))
            put("idempotency_key", txn.getString("idempotencyKey"))
            put("source", txn.getString("source"))
            put("source_package", txn.getString("sourcePackage"))
            put("direction", txn.getString("direction"))
            put("type", txn.getString("type"))
            put("amount", txn.getLong("amount"))
            put("currency", txn.optString("currency", "INR"))
            put("merchant", txn.getString("merchant"))
            put("category", txn.getString("category"))
            put("transaction_timestamp", txn.getLong("transactionTimestamp"))
            put("detection_timestamp", txn.optLong("detectionTimestamp", System.currentTimeMillis()))
            put("reference_id", if (txn.has("referenceId") && !txn.isNull("referenceId")) txn.getString("referenceId") else null as String?)
            put("account_hint", if (txn.has("accountHint") && !txn.isNull("accountHint")) txn.getString("accountHint") else null as String?)
            put("confidence", txn.optString("confidence", "high"))
            put("status", txn.optString("status", "confirmed"))
            put("payment_method", txn.optString("paymentMethod", "other"))
            put("raw_notification_id", if (txn.has("rawNotificationId") && !txn.isNull("rawNotificationId")) txn.getString("rawNotificationId") else null as String?)
            put("created_at", txn.optLong("createdAt", System.currentTimeMillis()))
            put("updated_at", System.currentTimeMillis())
            put("is_recurring", if (txn.optBoolean("isRecurring", false)) 1 else 0)
            put("notes", if (txn.has("notes") && !txn.isNull("notes")) txn.getString("notes") else null as String?)
        }
        writableDatabase.insertWithOnConflict("transactions", null, cv, SQLiteDatabase.CONFLICT_REPLACE)
    }

    @Synchronized
    fun getAllTransactions(): JSONArray {
        val array = JSONArray()
        readableDatabase.rawQuery("SELECT * FROM transactions ORDER BY transaction_timestamp DESC", null).use { cursor ->
            while (cursor.moveToNext()) {
                array.put(cursorRowToJson(cursor))
            }
        }
        return array
    }

    @Synchronized
    fun queryTransactions(
        query: String?,
        categories: List<String>?,
        types: List<String>?,
        limit: Int = 200,
        offset: Int = 0
    ): JSONArray {
        val array = JSONArray()
        val conditions = mutableListOf<String>()
        val args = mutableListOf<String>()

        if (!query.isNullOrBlank()) {
            conditions.add("(merchant LIKE ? OR category LIKE ? OR notes LIKE ? OR reference_id LIKE ?)")
            val q = "%$query%"
            args.add(q)
            args.add(q)
            args.add(q)
            args.add(q)
        }

        if (!categories.isNullOrEmpty() && !categories.contains("all")) {
            val placeholders = categories.joinToString(",") { "?" }
            conditions.add("category IN ($placeholders)")
            args.addAll(categories)
        }

        if (!types.isNullOrEmpty()) {
            val placeholders = types.joinToString(",") { "?" }
            conditions.add("type IN ($placeholders)")
            args.addAll(types)
        }

        val whereClause = if (conditions.isNotEmpty()) "WHERE " + conditions.joinToString(" AND ") else ""
        val sql = "SELECT * FROM transactions $whereClause ORDER BY transaction_timestamp DESC LIMIT $limit OFFSET $offset"

        readableDatabase.rawQuery(sql, args.toTypedArray()).use { cursor ->
            while (cursor.moveToNext()) {
                array.put(cursorRowToJson(cursor))
            }
        }
        return array
    }

    @Synchronized
    fun getTodaySpentPaise(): Long {
        val cal = java.util.Calendar.getInstance().apply {
            set(java.util.Calendar.HOUR_OF_DAY, 0)
            set(java.util.Calendar.MINUTE, 0)
            set(java.util.Calendar.SECOND, 0)
            set(java.util.Calendar.MILLISECOND, 0)
        }
        val startOfDay = cal.timeInMillis
        val sql = "SELECT SUM(amount) FROM transactions WHERE direction = 'debit' AND type = 'expense' AND transaction_timestamp >= ?"
        readableDatabase.rawQuery(sql, arrayOf(startOfDay.toString())).use { cursor ->
            if (cursor.moveToFirst() && !cursor.isNull(0)) {
                return cursor.getLong(0)
            }
        }
        return 0L
    }

    // ------------------------------------------------------------------------
    // User Settings
    // ------------------------------------------------------------------------
    @Synchronized
    fun getSettings(): JSONObject {
        readableDatabase.rawQuery("SELECT value FROM settings WHERE key = 'user_settings' LIMIT 1", null).use { cursor ->
            if (cursor.moveToFirst()) {
                return JSONObject(cursor.getString(0))
            }
        }
        return JSONObject()
    }

    @Synchronized
    fun updateSettings(partial: JSONObject): JSONObject {
        val current = getSettings()
        val keys = partial.keys()
        while (keys.hasNext()) {
            val k = keys.next()
            current.put(k, partial.get(k))
        }

        val cv = ContentValues().apply {
            put("key", "user_settings")
            put("value", current.toString())
        }
        writableDatabase.insertWithOnConflict("settings", null, cv, SQLiteDatabase.CONFLICT_REPLACE)
        return current
    }

    // ------------------------------------------------------------------------
    // Helpers
    // ------------------------------------------------------------------------
    private fun cursorRowToJson(cursor: android.database.Cursor): JSONObject {
        return JSONObject().apply {
            put("id", cursor.getString(cursor.getColumnIndexOrThrow("id")))
            put("idempotencyKey", cursor.getString(cursor.getColumnIndexOrThrow("idempotency_key")))
            put("source", cursor.getString(cursor.getColumnIndexOrThrow("source")))
            put("sourcePackage", cursor.getString(cursor.getColumnIndexOrThrow("source_package")))
            put("direction", cursor.getString(cursor.getColumnIndexOrThrow("direction")))
            put("type", cursor.getString(cursor.getColumnIndexOrThrow("type")))
            put("amount", cursor.getLong(cursor.getColumnIndexOrThrow("amount")))
            put("currency", cursor.getString(cursor.getColumnIndexOrThrow("currency")))
            put("merchant", cursor.getString(cursor.getColumnIndexOrThrow("merchant")))
            put("category", cursor.getString(cursor.getColumnIndexOrThrow("category")))
            put("transactionTimestamp", cursor.getLong(cursor.getColumnIndexOrThrow("transaction_timestamp")))
            put("detectionTimestamp", cursor.getLong(cursor.getColumnIndexOrThrow("detection_timestamp")))
            put("referenceId", cursor.getString(cursor.getColumnIndexOrThrow("reference_id")))
            put("accountHint", cursor.getString(cursor.getColumnIndexOrThrow("account_hint")))
            put("confidence", cursor.getString(cursor.getColumnIndexOrThrow("confidence")))
            put("status", cursor.getString(cursor.getColumnIndexOrThrow("status")))

            val pmCol = cursor.getColumnIndex("payment_method")
            val rawMethod = if (pmCol >= 0 && !cursor.isNull(pmCol)) cursor.getString(pmCol) else null
            val sourceVal = cursor.getString(cursor.getColumnIndexOrThrow("source"))
            val notesCol = cursor.getColumnIndex("notes")
            val notesVal = if (notesCol >= 0 && !cursor.isNull(notesCol)) cursor.getString(notesCol) else ""
            val refCol = cursor.getColumnIndex("reference_id")
            val refVal = if (refCol >= 0 && !cursor.isNull(refCol)) cursor.getString(refCol) else ""
            val acctCol = cursor.getColumnIndex("account_hint")
            val acctVal = if (acctCol >= 0 && !cursor.isNull(acctCol)) cursor.getString(acctCol) else ""

            val effectiveMethod = if (!rawMethod.isNullOrBlank() && rawMethod != "other") {
                rawMethod
            } else {
                inferPaymentMethod(sourceVal, notesVal, refVal, acctVal)
            }
            put("paymentMethod", effectiveMethod)

            put("rawNotificationId", cursor.getString(cursor.getColumnIndexOrThrow("raw_notification_id")))
            put("createdAt", cursor.getLong(cursor.getColumnIndexOrThrow("created_at")))
            put("updatedAt", cursor.getLong(cursor.getColumnIndexOrThrow("updated_at")))
            put("isRecurring", cursor.getInt(cursor.getColumnIndexOrThrow("is_recurring")) == 1)
            put("notes", cursor.getString(cursor.getColumnIndexOrThrow("notes")))
        }
    }

    private fun inferPaymentMethod(source: String, notes: String, refId: String, accountHint: String): String {
        val lowerSource = source.lowercase()
        val lowerNotes = notes.lowercase()
        val lowerRef = refId.lowercase()
        val lowerAcct = accountHint.lowercase()
        val combined = "$lowerSource $lowerNotes $lowerRef $lowerAcct"

        return when {
            combined.contains("upi") ||
            combined.contains("vpa") ||
            combined.contains("google pay") ||
            combined.contains("phonepe") ||
            combined.contains("paytm") ||
            combined.contains("bhim") ||
            combined.contains("cred") ||
            combined.contains("@ok") ||
            combined.contains("@icici") ||
            combined.contains("@ybl") ||
            combined.contains("@ibl") ||
            combined.contains("@axis") ||
            java.util.regex.Pattern.compile("@[a-zA-Z0-9._-]+").matcher(combined).find() ||
            java.util.regex.Pattern.compile("\\b\\d{12}\\b").matcher(combined).find() -> "upi"

            combined.contains("card") ||
            combined.contains("visa") ||
            combined.contains("mastercard") ||
            combined.contains("rupay") ||
            combined.contains("amex") -> "card"

            combined.contains("atm") -> "atm"
            combined.contains("netbanking") || combined.contains("neft") || combined.contains("rtgs") || combined.contains("imps") -> "netbanking"
            else -> "other"
        }
    }
}
