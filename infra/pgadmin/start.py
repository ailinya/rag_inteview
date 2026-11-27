"""Register the project database on the first pgAdmin login."""

import json
import os
from pathlib import Path

server = {
    "Name": "Zhiyu PostgreSQL",
    "Group": "Servers",
    "Host": "postgres",
    "Port": 5432,
    "MaintenanceDB": os.environ["POSTGRES_DB"],
    "Username": os.environ["POSTGRES_USER"],
    "ConnectionParameters": {"sslmode": "prefer"},
}
Path(os.environ["PGADMIN_SERVER_JSON_FILE"]).write_text(json.dumps({"Servers": {"1": server}}))
os.execv("/entrypoint.sh", ["/entrypoint.sh"])
