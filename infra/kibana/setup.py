"""Set the Kibana service credential in this Compose project's Elasticsearch."""

import base64
import json
import os
from urllib.error import HTTPError
from urllib.request import ProxyHandler, Request, build_opener

http = build_opener(ProxyHandler({}))
endpoint = "http://elasticsearch:9200/_security"
password = os.environ["KIBANA_SYSTEM_PASSWORD"]


def auth(username, secret):
    return "Basic " + base64.b64encode(f"{username}:{secret}".encode()).decode()


probe = Request(f"{endpoint}/_authenticate", headers={"Authorization": auth("kibana_system", password)})
try:
    with http.open(probe, timeout=10):
        pass
except HTTPError as error:
    if error.code != 401:
        raise
    request = Request(
        f"{endpoint}/user/kibana_system/_password",
        data=json.dumps({"password": password}).encode(),
        headers={"Authorization": auth("elastic", os.environ["ELASTIC_PASSWORD"]), "Content-Type": "application/json"},
    )
    with http.open(request, timeout=10):
        pass
