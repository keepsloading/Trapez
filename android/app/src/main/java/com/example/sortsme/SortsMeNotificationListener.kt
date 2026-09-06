package com.example.sortsme

import android.content.Intent
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import com.example.sortsme.engine.NativeTransactionEngine

class SortsMeNotificationListener : NotificationListenerService() {

    companion object {
        const val ACTION_NEW_TRANSACTION = "me.sorts.app.NEW_TRANSACTION"
    }

    override fun onNotificationPosted(sbn: StatusBarNotification?) {
        if (sbn == null) return

        try {
            val ingested = NativeTransactionEngine.ingestStatusBarNotification(sbn, this)
            if (ingested) {
                // Broadcast to active UI if running
                val intent = Intent(ACTION_NEW_TRANSACTION)
                sendBroadcast(intent)
            }
        } catch (e: Exception) {
            // Guard against crash in listener service
            e.printStackTrace()
        }
    }

    override fun onNotificationRemoved(sbn: StatusBarNotification?) {
        // No action needed on dismissal
    }

    override fun onListenerConnected() {
        super.onListenerConnected()
    }

    override fun onListenerDisconnected() {
        super.onListenerDisconnected()
    }
}
