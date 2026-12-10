package com.investiq.moneymanager
import android.Manifest
import android.content.pm.PackageManager
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.core.content.ContextCompat
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import kotlinx.coroutines.launch

class MainActivity:ComponentActivity(){ override fun onCreate(savedInstanceState:Bundle?){super.onCreate(savedInstanceState); val dao=FinanceDatabase.get(this).dao(); setContent { MaterialTheme(colorScheme=darkColorScheme()) { val rows by dao.observeAll().collectAsStateWithLifecycle(emptyList()); val scope=rememberCoroutineScope(); var granted by remember { mutableStateOf(ContextCompat.checkSelfPermission(this,Manifest.permission.RECEIVE_SMS)==PackageManager.PERMISSION_GRANTED) }; val ask=rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()){granted=it}; val spent=rows.filter{it.direction=="EXPENSE"}.sumOf{it.amount}; val income=rows.filter{it.direction=="INCOME"}.sumOf{it.amount}; val groups=rows.filter{it.direction=="EXPENSE"}.groupBy{it.category}.mapValues{it.value.sumOf{t->t.amount}}.toList().sortedByDescending{it.second}; Scaffold { pad-> LazyColumn(Modifier.fillMaxSize().padding(pad).padding(18.dp),verticalArrangement=Arrangement.spacedBy(12.dp)){ item{Text("InvestIQ Money",style=MaterialTheme.typography.headlineMedium); Text("Private • Offline • Free",color=MaterialTheme.colorScheme.primary)}; item{Card{Column(Modifier.padding(16.dp)){Text("Total detected spending");Text("₹"+"%.2f".format(spent),style=MaterialTheme.typography.headlineLarge);Text("Income ₹"+"%.2f".format(income));Text("Net cash flow ₹"+"%.2f".format(income-spent))}}}; item{Button(onClick={ask.launch(Manifest.permission.RECEIVE_SMS)}){Text(if(granted) "SMS permission granted" else "Enable transaction SMS")};Text("Optional. Eligible transaction alerts are processed locally. OTP messages are ignored.",style=MaterialTheme.typography.bodySmall)}; item{Text("Spending by category",style=MaterialTheme.typography.titleLarge)}; items(groups){(name,value)->Card{Row(Modifier.fillMaxWidth().padding(14.dp),horizontalArrangement=Arrangement.SpaceBetween){Text(name);Text("₹"+"%.2f".format(value))}}}; item{Text("Recent transactions",style=MaterialTheme.typography.titleLarge)}; items(rows.take(100)){tx->Card{Column(Modifier.fillMaxWidth().padding(12.dp)){Row(Modifier.fillMaxWidth(),horizontalArrangement=Arrangement.SpaceBetween){Text(tx.merchant);Text((if(tx.direction=="EXPENSE")"−" else "+")+"₹"+"%.2f".format(tx.amount))};Text(tx.category+" • "+java.text.SimpleDateFormat("dd MMM yyyy",java.util.Locale.getDefault()).format(java.util.Date(tx.occurredAt)));TextButton(onClick={scope.launch{dao.delete(tx.id)}}){Text("Delete")}}}}; item{Text("Offline insight",style=MaterialTheme.typography.titleLarge); val top=groups.firstOrNull(); Card{Text(if(top==null) "Once transaction alerts are detected, your largest spending category and savings trends will appear here." else top.first+" is your largest detected category at ₹"+"%.0f".format(top.second)+". Consider setting a monthly limit and reviewing merchant-level spending.",Modifier.padding(16.dp))}} } } } } } }
