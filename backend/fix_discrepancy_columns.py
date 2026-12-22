
import sqlite3

DATABASE = "ledgerlift.db"

conn = sqlite3.connect(DATABASE)

try:
    conn.execute("PRAGMA foreign_keys=OFF")

    conn.execute("""
        CREATE TABLE discrepancies_new (
            id INTEGER PRIMARY KEY,
            invoice_id INTEGER NOT NULL,
            discrepancy_type VARCHAR(100) NOT NULL,
            severity VARCHAR(50) NOT NULL DEFAULT 'medium',
            expected_value VARCHAR(255),
            actual_value VARCHAR(255),
            difference_amount NUMERIC(18, 2),
            description TEXT NOT NULL,
            evidence JSON,
            status VARCHAR(50) NOT NULL DEFAULT 'open',
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY(invoice_id) REFERENCES invoices(id)
        )
    """)

    conn.execute("""
        INSERT INTO discrepancies_new (
            id, invoice_id, discrepancy_type, severity,
            expected_value, actual_value, difference_amount,
            description, evidence, status, created_at
        )
        SELECT
            id, invoice_id, discrepancy_type, severity,
            CAST(expected_value AS TEXT),
            CAST(actual_value AS TEXT),
            difference_amount, description, evidence, status, created_at
        FROM discrepancies
    """)

    conn.execute("DROP TABLE discrepancies")
    conn.execute("ALTER TABLE discrepancies_new RENAME TO discrepancies")

    conn.commit()
    print("SUCCESS: Discrepancy columns now support text and numeric values.")

except Exception:
    conn.rollback()
    raise

finally:
    conn.execute("PRAGMA foreign_keys=ON")
    conn.close()
