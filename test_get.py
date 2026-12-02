import requests

url = "http://localhost:8000/api/v1/entities/?world_id=f2a4aec5-c680-4854-87a5-bf0b527df520"
response = requests.get(url)
print(response.status_code)
print(response.json())
