package com.investiq.moneymanager
import android.content.*
import android.provider.Telephony
import android.telephony.SmsMessage
import kotlinx.coroutines.*
class TransactionSmsReceiver:BroadcastReceiver(){ override fun onReceive(context:Context,intent:Intent){ if(intent.action!=Telephony.Sms.Intents.SMS_RECEIVED_ACTION)return; val pending=goAsync(); val messages=Telephony.Sms.Intents.getMessagesFromIntent(intent); CoroutineScope(Dispatchers.IO).launch { try { val dao=FinanceDatabase.get(context).dao(); messages.forEach { sms-> val p=SmsParser.parse(sms.messageBody.orEmpty(),sms.timestampMillis)?:return@forEach; if(dao.find(p.fingerprint)==null) dao.insert(Transaction(fingerprint=p.fingerprint,amount=p.amount,merchant=p.merchant,category=p.category,direction=p.direction,occurredAt=p.time)) } } finally { pending.finish() } } } }
