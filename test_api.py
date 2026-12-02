import requests

url = "http://localhost:8000/api/v1/entities/"
payload = {
    "world_id": "f2a4aec5-c680-4854-87a5-bf0b527df520",  # from the logs
    "node_kind": "article",
    "name": "Test Article",
    "slug": "test-article",
    "type": "character",
    "metadata_": {}
}
response = requests.post(url, json=payload)
print(response.status_code)
print(response.json())
