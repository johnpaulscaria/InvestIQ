package com.investiq.moneymanager
import android.content.Context
import androidx.room.*
import kotlinx.coroutines.flow.Flow

@Dao
interface TransactionDao {
    @Query("SELECT * FROM transactions ORDER BY occurredAt DESC")
    fun observeAll(): Flow<List<Transaction>>
    @Query("SELECT * FROM transactions ORDER BY occurredAt DESC")
    suspend fun allNow(): List<Transaction>
    @Insert(onConflict = OnConflictStrategy.IGNORE)
    suspend fun insert(tx: Transaction)
    @Query("SELECT * FROM transactions WHERE fingerprint=:fp LIMIT 1")
    suspend fun find(fp: String): Transaction?
    @Query("DELETE FROM transactions WHERE id=:id")
    suspend fun delete(id: Long)
}
@Database(entities=[Transaction::class], version=1, exportSchema=false)
abstract class FinanceDatabase : RoomDatabase() {
    abstract fun dao(): TransactionDao
    companion object {
        @Volatile private var instance: FinanceDatabase? = null
        fun get(c: Context): FinanceDatabase = instance ?: synchronized(this) {
            instance ?: Room.databaseBuilder(c.applicationContext, FinanceDatabase::class.java, "money.db").build().also { instance = it }
        }
    }
}
