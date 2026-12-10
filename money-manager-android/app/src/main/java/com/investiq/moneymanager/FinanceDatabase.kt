package com.investiq.moneymanager
import android.content.Context
import androidx.room.*
import androidx.sqlite.db.SupportSQLiteDatabase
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
@Database(entities=[Transaction::class], version=2, exportSchema=false)
abstract class FinanceDatabase : RoomDatabase() {
    abstract fun dao(): TransactionDao
    companion object {
        @Volatile private var instance: FinanceDatabase? = null
        private val MIGRATION_1_2 = object : Migration(1,2) {
            override fun migrate(db: SupportSQLiteDatabase) {
                db.execSQL("ALTER TABLE transactions ADD COLUMN bankCode TEXT")
            }
        }
        fun get(c: Context): FinanceDatabase = instance ?: synchronized(this) {
            instance ?: Room.databaseBuilder(c.applicationContext, FinanceDatabase::class.java, "money.db")
                .addMigrations(MIGRATION_1_2).build().also { instance = it }
        }
    }
}
