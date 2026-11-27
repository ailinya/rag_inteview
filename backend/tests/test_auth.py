def test_login_contract_sets_session_cookies(api_contract):
    login = api_contract["paths"]["/api/auth/login"]["post"]
    assert login["security"] == []
    success = login["responses"]["200"]
    assert "Set-Cookie" in success["headers"]
    assert success["content"]["application/json"]["schema"]["$ref"].endswith("/UserEnvelope")
