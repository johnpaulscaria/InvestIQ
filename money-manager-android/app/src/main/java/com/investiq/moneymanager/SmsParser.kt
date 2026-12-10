package com.investiq.moneymanager
import java.security.MessageDigest

data class Parsed(val amount:Double,val merchant:String,val category:String,val direction:String,val time:Long,val fingerprint:String,val bankCode:String?)
object SmsParser {
 private val amountPattern=Regex("(?i)(?:INR|Rs\\.?|₹)\\s?([0-9,]+(?:\\.[0-9]{1,2})?)|(?:debited|credited|spent|received).*?([0-9,]+(?:\\.[0-9]{1,2})?)")
 private val debit=listOf("debited","spent","purchase","paid","withdrawn","sent")
 private val credit=listOf("credited","received","deposited","refund")
 private val investmentSignals = listOf("sip", "systematic investment", "mutual fund", "mutual funds", "mf purchase", "mf investment", "fund units", "units allotted", "investment", "invested", "groww", "zerodha", "coin by zerodha", "kuvera", "etmoney", "paytm money", "cams", "kfintech", "bse star mf", "nse nmf")
 private val rules=linkedMapOf("Food" to listOf("swiggy","zomato","restaurant","cafe","food","dominos"),"Transport" to listOf("uber","ola","rapido","metro","petrol","irctc"),"Shopping" to listOf("amazon","flipkart","myntra"),"Bills" to listOf("electricity","recharge","airtel","jio","broadband"),"Health" to listOf("pharmacy","hospital","medical"))
 private fun identifyBank(body:String,sender:String):String? {
   val source = (sender + " " + body).lowercase()
   val sib = source.contains("south indian bank") || Regex("\\b(sibl|sibank|sib)\\b").containsMatchIn(source)
   val federal = source.contains("federal bank") || Regex("\\b(fdrl|fdrlbnk|fdrlbank|fbl|federal)\\b").containsMatchIn(source)
   return when { sib && !federal -> "SIB"; federal && !sib -> "FEDERAL"; else -> null }
 }
 fun parse(body:String,time:Long,sender:String=""):Parsed? {
   val s=body.lowercase()
   if(listOf("otp","verification code","one time password").any{s.contains(it)}) return null
   if((debit+credit).none{s.contains(it)}) return null
   val m=amountPattern.find(body)?:return null
   val raw=m.groupValues.drop(1).firstOrNull{it.isNotBlank()}?:return null
   val amount=raw.replace(",","").toDoubleOrNull()?:return null
   if(amount<=0||amount>100000000) return null
   val direction=if(credit.any{s.contains(it)}) "INCOME" else "EXPENSE"
   val merchant=Regex("(?i)(?:to|at|from|towards)\\s+([A-Za-z0-9 ._-]{2,35})").find(body)?.groupValues?.get(1)?.trim()?.take(35)?:"Unknown merchant"
   val category=if(direction=="INCOME") "Income" else if(investmentSignals.any { s.contains(it) }) "Investment" else rules.entries.firstOrNull{e->e.value.any{s.contains(it)}}?.key?:"Other"
   val bankCode=identifyBank(body,sender)
   val fp=MessageDigest.getInstance("SHA-256").digest("$time|$amount|$merchant|$direction|$bankCode".toByteArray()).joinToString(""){ "%02x".format(it) }
   return Parsed(amount,merchant,category,direction,time,fp,bankCode)
 }
}
