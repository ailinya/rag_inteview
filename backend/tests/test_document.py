def test_document_upload_contract_queues_indexing(api_contract):
    upload = api_contract["paths"]["/api/knowledge-bases/{libraryId}/files"]["post"]
    assert "multipart/form-data" in upload["requestBody"]["content"]
    required_headers = {p["name"] for p in upload["parameters"] if p["in"] == "header" and p["required"]}
    assert "Idempotency-Key" in required_headers
    result = upload["responses"]["202"]["content"]["application/json"]["schema"]
    assert result["$ref"] == "#/components/schemas/FileQueued"
