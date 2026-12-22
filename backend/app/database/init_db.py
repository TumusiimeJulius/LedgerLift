from app.database.connection import Base, engine
from app.models import *


def initialize_database():
    Base.metadata.create_all(bind=engine)


if __name__ == "__main__":
    initialize_database()
    print("LedgerLift database initialized successfully.")