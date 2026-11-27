def test_library_list_contract_requires_session_and_paginates(api_contract):
    listing = api_contract["paths"]["/api/knowledge-bases"]["get"]
    assert {"accessCookie": []} in listing["security"]
    parameters = {p["name"] for p in listing["parameters"] if p["in"] == "query"}
    assert {"page", "pageSize"} <= parameters
    assert "401" in listing["responses"]
