package com.investiq.moneymanager

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.time.Instant
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

object SupabaseSync {
    private const val BASE_URL = "https://nkkgzlxgtrnlgqmnvmjj.supabase.co"
    private const val API_KEY = "sb_publishable_j8DVQ7seI0aozKMDPT2Q5Q_O2zjRrhS"
    private const val PREFS = "investiq_sync"
    private val table = "$BASE_URL/rest/v1/money_transactions"
    private fun prefs(context: Context) = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    fun isSignedIn(context: Context) = prefs(context).getString("refresh_token", null) != null
    fun email(context: Context) = prefs(context).getString("email", null).orEmpty()

    suspend fun signIn(context: Context, email: String, password: String) = withContext(Dispatchers.IO) {
        val body = JSONObject().put("email", email.trim()).put("password", password)
        val json = JSONObject(request("POST", "$BASE_URL/auth/v1/token?grant_type=password", body.toString()))
        val user = json.getJSONObject("user")
        prefs(context).edit().putString("access_token", json.getString("access_token"))
            .putString("refresh_token", json.getString("refresh_token"))
            .putString("user_id", user.getString("id"))
            .putString("email", user.optString("email", email.trim()))
            .putLong("expires_at", System.currentTimeMillis() + json.optLong("expires_in", 3600L) * 1000L).apply()
    }

    suspend fun signOut(context: Context) = withContext(Dispatchers.IO) {
        val p = prefs(context)
        val token = p.getString("access_token", null)
        if (token != null) runCatching { request("POST", "$BASE_URL/auth/v1/logout", null, token) }
        p.edit().clear().apply()
    }

    suspend fun sync(context: Context, transactions: List<Transaction>): Int = withContext(Dispatchers.IO) {
        if (transactions.isEmpty()) return@withContext 0
        val p = prefs(context)
        val userId = p.getString("user_id", null) ?: error("Sign in to UnderstandMoney first.")
        val rows = JSONArray()
        transactions.forEach { tx ->
            rows.put(JSONObject().put("user_id", userId).put("fingerprint", tx.fingerprint)
                .put("amount", tx.amount).put("merchant", tx.merchant).put("category", tx.category)
                .put("direction", tx.direction).put("bank_code", tx.bankCode).put("occurred_at", Instant.ofEpochMilli(tx.occurredAt).toString())
                .put("source", "sms"))
        }
        var token = validAccessToken(context)
        try {
            request("POST", "$table?on_conflict=user_id,fingerprint", rows.toString(), token,
                mapOf("Prefer" to "resolution=ignore-duplicates,return=minimal"))
        } catch (e: Exception) {
            if (!e.message.orEmpty().contains("(401)")) throw e
            token = refresh(context)
            request("POST", "$table?on_conflict=user_id,fingerprint", rows.toString(), token,
                mapOf("Prefer" to "resolution=ignore-duplicates,return=minimal"))
        }
        transactions.size
    }

    private suspend fun validAccessToken(context: Context): String {
        val p = prefs(context)
        val token = p.getString("access_token", null) ?: error("Sign in to UnderstandMoney first.")
        return if (p.getLong("expires_at", 0L) < System.currentTimeMillis() + 60000L) refresh(context) else token
    }

    private suspend fun refresh(context: Context): String = withContext(Dispatchers.IO) {
        val p = prefs(context)
        val refreshToken = p.getString("refresh_token", null) ?: error("Session expired. Sign in again.")
        val json = JSONObject(request("POST", "$BASE_URL/auth/v1/token?grant_type=refresh_token",
            JSONObject().put("refresh_token", refreshToken).toString()))
        val token = json.getString("access_token")
        p.edit().putString("access_token", token).putString("refresh_token", json.getString("refresh_token"))
            .putLong("expires_at", System.currentTimeMillis() + json.optLong("expires_in", 3600L) * 1000L).apply()
        token
    }

    private fun request(method: String, url: String, body: String?, bearer: String? = null,
                        extraHeaders: Map<String, String> = emptyMap()): String {
        val connection = (URL(url).openConnection() as HttpURLConnection).apply {
            requestMethod = method
            connectTimeout = 15000
            readTimeout = 20000
            setRequestProperty("apikey", API_KEY)
            setRequestProperty("Accept", "application/json")
            if (bearer != null) setRequestProperty("Authorization", "Bearer $bearer")
            if (body != null) { doOutput = true; setRequestProperty("Content-Type", "application/json") }
            extraHeaders.forEach { (key, value) -> setRequestProperty(key, value) }
        }
        try {
            if (body != null) connection.outputStream.use { it.write(body.toByteArray(Charsets.UTF_8)) }
            val code = connection.responseCode
            val stream = if (code in 200..299) connection.inputStream else connection.errorStream
            val response = stream?.bufferedReader()?.use { it.readText() }.orEmpty()
            if (code !in 200..299) error("UnderstandMoney sync failed ($code): $response")
            response
        } finally { connection.disconnect() }
    }
}
