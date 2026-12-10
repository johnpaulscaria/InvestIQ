package com.investiq.moneymanager
import java.security.MessageDigest

data class Parsed(val amount:Double,val merchant:String,val category:String,val direction:String,val time:Long,val fingerprint:String)
object SmsParser {
 private val amountPattern=Regex("(?i)(?:INR|Rs\\.?|₹)\\s?([0-9,]+(?:\\.[0-9]{1,2})?)|(?:debited|credited|spent|received).*?([0-9,]+(?:\\.[0-9]{1,2})?)")
 private val debit=listOf("debited","spent","purchase","paid","withdrawn","sent")
 private val credit=listOf("credited","received","deposited","refund")
 private val rules=linkedMapOf("Food" to listOf("swiggy","zomato","restaurant","cafe","food","dominos"),"Transport" to listOf("uber","ola","rapido","metro","petrol","irctc"),"Shopping" to listOf("amazon","flipkart","myntra"),"Bills" to listOf("electricity","recharge","airtel","jio","broadband"),"Health" to listOf("pharmacy","hospital","medical"),"Investment" to listOf("zerodha","groww","mutual fund","sip"))
 fun parse(body:String,time:Long):Parsed? { val s=body.lowercase(); if(listOf("otp","verification code","one time password").any{s.contains(it)}) return null; if((debit+credit).none{s.contains(it)}) return null; val m=amountPattern.find(body)?:return null; val raw=m.groupValues.drop(1).firstOrNull{it.isNotBlank()}?:return null; val amount=raw.replace(",","").toDoubleOrNull()?:return null; if(amount<=0||amount>100000000) return null; val direction=if(credit.any{s.contains(it)}) "INCOME" else "EXPENSE"; val merchant=Regex("(?i)(?:to|at|from|towards)\\s+([A-Za-z0-9 ._-]{2,35})").find(body)?.groupValues?.get(1)?.trim()?.take(35)?:"Unknown merchant"; val category=if(direction=="INCOME") "Income" else rules.entries.firstOrNull{e->e.value.any{s.contains(it)}}?.key?:"Other"; val fp=MessageDigest.getInstance("SHA-256").digest("$time|$amount|$merchant|$direction".toByteArray()).joinToString(""){ "%02x".format(it) }; return Parsed(amount,merchant,category,direction,time,fp) }
}
