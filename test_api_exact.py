import requests

url = "http://localhost:8000/api/v1/entities/"
payload = {
    "world_id": "f2a4aec5-c680-4854-87a5-bf0b527df520",
    "name": "Test Article 2",
    "slug": "test-article-2",
    "node_kind": "article",
    "type": "character",
    "parent_id": None,
    "metadata_": {
        "kind": "generic",
        "roles": ["character"],
        "essential": { "status": "Alive" },
        "advanced": {},
        "capabilities": {},
        "narrative": {}
    }
}
response = requests.post(url, json=payload)
print(response.status_code)
print(response.json())
