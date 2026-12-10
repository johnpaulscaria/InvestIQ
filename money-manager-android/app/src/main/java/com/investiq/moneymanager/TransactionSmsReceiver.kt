package com.investiq.moneymanager
import android.content.*
import android.provider.Telephony
import kotlinx.coroutines.*

class TransactionSmsReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action != Telephony.Sms.Intents.SMS_RECEIVED_ACTION) return
        val pending = goAsync()
        val messages = Telephony.Sms.Intents.getMessagesFromIntent(intent)
        CoroutineScope(Dispatchers.IO).launch {
            try {
                val dao = FinanceDatabase.get(context).dao()
                messages.forEach { sms ->
                    val parsed = SmsParser.parse(sms.messageBody.orEmpty(), sms.timestampMillis, sms.originatingAddress.orEmpty()) ?: return@forEach
                    if (dao.find(parsed.fingerprint) == null) {
                        dao.insert(Transaction(fingerprint = parsed.fingerprint, amount = parsed.amount, merchant = parsed.merchant,
                            category = parsed.category, direction = parsed.direction, occurredAt = parsed.time, bankCode = parsed.bankCode))
                    }
                }
                if (SupabaseSync.isSignedIn(context)) runCatching { SupabaseSync.sync(context, dao.allNow()) }
            } finally { pending.finish() }
        }
    }
}
