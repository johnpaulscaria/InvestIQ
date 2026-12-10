package com.investiq.moneymanager

import android.Manifest
import android.content.pm.PackageManager
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.core.content.ContextCompat
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import kotlinx.coroutines.launch
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val dao = FinanceDatabase.get(this).dao()
        setContent {
            MaterialTheme(colorScheme = darkColorScheme()) {
                val rows by dao.observeAll().collectAsStateWithLifecycle(emptyList())
                val scope = rememberCoroutineScope()
                var granted by remember { mutableStateOf(ContextCompat.checkSelfPermission(this, Manifest.permission.RECEIVE_SMS) == PackageManager.PERMISSION_GRANTED) }
                var account by remember { mutableStateOf(SupabaseSync.email(this)) }
                var email by remember { mutableStateOf(account) }
                var password by remember { mutableStateOf("") }
                var busy by remember { mutableStateOf(false) }
                var status by remember { mutableStateOf(if (account.isBlank()) "Sign in to sync transactions to your UnderstandMoney website." else "Connected as $account") }
                val ask = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { granted = it }
                val spent = rows.filter { it.direction == "EXPENSE" }.sumOf { it.amount }
                val income = rows.filter { it.direction == "INCOME" }.sumOf { it.amount }
                val groups = rows.filter { it.direction == "EXPENSE" }.groupBy { it.category }.mapValues { it.value.sumOf { tx -> tx.amount } }.toList().sortedByDescending { it.second }
                Scaffold { pad ->
                    LazyColumn(Modifier.fillMaxSize().padding(pad).padding(18.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                        item {
                            Text("UnderstandMoney", style = MaterialTheme.typography.headlineMedium)
                            Text("Private • SMS processed on this phone • INR", color = MaterialTheme.colorScheme.primary)
                        }
                        item {
                            Card { Column(Modifier.padding(16.dp)) {
                                Text("Detected spending")
                                Text("₹" + "%.2f".format(spent), style = MaterialTheme.typography.headlineLarge)
                                Text("Income ₹" + "%.2f".format(income))
                                Text("Net cash flow ₹" + "%.2f".format(income - spent))
                                Text("${rows.size} locally stored transaction alerts")
                            } }
                        }
                        item {
                            Card { Column(Modifier.fillMaxWidth().padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                Text("Connect to UnderstandMoney", style = MaterialTheme.typography.titleLarge)
                                if (account.isBlank()) {
                                    OutlinedTextField(value = email, onValueChange = { email = it }, label = { Text("UnderstandMoney email") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                                    OutlinedTextField(value = password, onValueChange = { password = it }, label = { Text("Password") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                                    Button(enabled = !busy && email.isNotBlank() && password.isNotBlank(), onClick = {
                                        busy = true
                                        scope.launch {
                                            try {
                                                SupabaseSync.signIn(this@MainActivity, email, password)
                                                account = SupabaseSync.email(this@MainActivity)
                                                password = ""
                                                val count = SupabaseSync.sync(this@MainActivity, dao.allNow())
                                                status = "Connected. Synced $count transaction records."
                                            } catch (e: Exception) { status = e.message ?: "Sign-in failed." }
                                            busy = false
                                        }
                                    }, modifier = Modifier.fillMaxWidth()) { Text(if (busy) "Connecting…" else "Sign in and sync") }
                                } else {
                                    Text("Connected as $account")
                                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                        Button(enabled = !busy, onClick = {
                                            busy = true
                                            scope.launch {
                                                try { val count = SupabaseSync.sync(this@MainActivity, dao.allNow()); status = "Sync complete. Checked $count local records." }
                                                catch (e: Exception) { status = e.message ?: "Sync failed." }
                                                busy = false
                                            }
                                        }) { Text(if (busy) "Syncing…" else "Sync now") }
                                        OutlinedButton(enabled = !busy, onClick = {
                                            scope.launch { SupabaseSync.signOut(this@MainActivity); account = ""; status = "Signed out. Local transactions remain on this phone." }
                                        }) { Text("Sign out") }
                                    }
                                }
                                Text(status, style = MaterialTheme.typography.bodySmall)
                            } }
                        }
                        item {
                            Button(onClick = { ask.launch(Manifest.permission.RECEIVE_SMS) }, modifier = Modifier.fillMaxWidth()) {
                                Text(if (granted) "SMS permission enabled" else "Enable transaction SMS")
                            }
                            Text("Optional. Eligible transaction alerts are processed on-device. OTPs and message contents are not uploaded.", style = MaterialTheme.typography.bodySmall)
                        }
                        item { Text("Spending by category", style = MaterialTheme.typography.titleLarge) }
                        items(groups) { (name, value) ->
                            Card { Row(Modifier.fillMaxWidth().padding(14.dp), horizontalArrangement = Arrangement.SpaceBetween) { Text(name); Text("₹" + "%.2f".format(value)) } }
                        }
                        item { Text("Recent transactions", style = MaterialTheme.typography.titleLarge) }
                        items(rows.take(100)) { tx ->
                            Card { Column(Modifier.fillMaxWidth().padding(12.dp)) {
                                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                    Text(tx.merchant)
                                    Text((if (tx.direction == "EXPENSE") "−" else "+") + "₹" + "%.2f".format(tx.amount))
                                }
                                Text(tx.category + " • " + SimpleDateFormat("dd MMM yyyy", Locale.getDefault()).format(Date(tx.occurredAt)))
                            } }
                        }
                        item {
                            Text("Privacy", style = MaterialTheme.typography.titleLarge)
                            Text("Only extracted transaction fields are synced after you sign in. SMS text, OTPs and contacts are never sent to UnderstandMoney. Review detected transactions because bank alert formats vary.", style = MaterialTheme.typography.bodySmall)
                        }
                    }
                }
            }
        }
    }
}
