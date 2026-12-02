import sys
from alembic.config import Config
from alembic import command

def run_migrations():
    alembic_cfg = Config("alembic.ini")
    try:
        command.revision(alembic_cfg, autogenerate=True, message="Add entity metadata and parent_id and node_kind")
        command.upgrade(alembic_cfg, "head")
        print("Migrations applied successfully!")
    except Exception as e:
        print(f"Error running migrations: {e}")

if __name__ == "__main__":
    run_migrations()
