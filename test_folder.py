import requests

url = "http://localhost:8000/api/v1/entities/"
payload = {
    "world_id": "f2a4aec5-c680-4854-87a5-bf0b527df520",
    "name": "Test Folder",
    "slug": "test-folder",
    "node_kind": "folder",
    "type": None,
    "parent_id": None,
}
response = requests.post(url, json=payload)
print(response.status_code)
print(response.json())
