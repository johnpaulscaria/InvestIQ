package com.investiq.moneymanager
import androidx.room.Entity
import androidx.room.PrimaryKey
@Entity(tableName="transactions")
data class Transaction(@PrimaryKey(autoGenerate=true) val id:Long=0,val fingerprint:String,val amount:Double,val merchant:String,val category:String,val direction:String,val occurredAt:Long,val bankCode:String?=null)
