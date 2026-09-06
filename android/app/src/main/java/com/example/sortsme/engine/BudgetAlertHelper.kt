package com.example.sortsme.engine

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import com.example.sortsme.MainActivity
import com.example.sortsme.R
import com.example.sortsme.db.SortsMeDbHelper
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

object BudgetAlertHelper {
    private const val CHANNEL_ID = "budget_limit_channel"
    private const val NOTIFICATION_ID = 1001

    @Synchronized
    fun checkAndTriggerBudgetAlert(context: Context) {
        try {
            val db = SortsMeDbHelper.getInstance(context)
            val settings = db.getSettings()
            val dailyBudget = settings.optLong("dailyBudget", 0L)
            if (dailyBudget <= 0L) return

            val todaySpent = db.getTodaySpentPaise()
            if (todaySpent <= dailyBudget) return

            val todayDateStr = SimpleDateFormat("yyyy-MM-dd", Locale.getDefault()).format(Date())
            val prefs = context.getSharedPreferences("sortsme_budget_alerts", Context.MODE_PRIVATE)
            val lastNotifiedDate = prefs.getString("last_overbudget_date", null)

            // Alert once per calendar day when threshold is crossed
            if (lastNotifiedDate == todayDateStr) {
                return
            }

            val currency = settings.optString("currency", "INR")
            val symbol = when (currency) {
                "USD" -> "$"
                "EUR" -> "€"
                "GBP" -> "£"
                else -> "₹"
            }
            val spentFormatted = String.format(Locale.US, "%s%.2f", symbol, todaySpent / 100.0)
            val budgetFormatted = String.format(Locale.US, "%s%.2f", symbol, dailyBudget / 100.0)

            sendNotification(
                context = context,
                title = "Daily Budget Exceeded",
                message = "You've spent $spentFormatted today (Budget: $budgetFormatted)."
            )

            prefs.edit().putString("last_overbudget_date", todayDateStr).apply()
        } catch (e: Exception) {
            e.printStackTrace()
        }
    }

    private fun sendNotification(context: Context, title: String, message: String) {
        val notificationManager = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel(
                CHANNEL_ID,
                "Daily Budget Alerts",
                NotificationManager.IMPORTANCE_HIGH
            ).apply {
                description = "Notifies when your spending exceeds the daily budget"
                enableVibration(true)
            }
            notificationManager.createNotificationChannel(channel)
        }

        val intent = Intent(context, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
        }
        val pendingIntent = PendingIntent.getActivity(
            context,
            0,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val notification = NotificationCompat.Builder(context, CHANNEL_ID)
            .setSmallIcon(R.mipmap.ic_launcher)
            .setContentTitle(title)
            .setContentText(message)
            .setStyle(NotificationCompat.BigTextStyle().bigText(message))
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setAutoCancel(true)
            .setContentIntent(pendingIntent)
            .build()

        try {
            NotificationManagerCompat.from(context).notify(NOTIFICATION_ID, notification)
        } catch (e: SecurityException) {
            e.printStackTrace()
        }
    }
}
