import logging
import traceback
from time import perf_counter
from uuid import uuid4

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from pydantic import BaseModel
from starlette.exceptions import HTTPException


class FieldError(BaseModel):
    field: str
    message: str


class ErrorResponse(BaseModel):
    code: str
    message: str
    requestId: str
    fieldErrors: list[FieldError] | None = None


HTTP_CODES = {
    400: "MALFORMED_REQUEST", 401: "SESSION_REQUIRED", 403: "FORBIDDEN",
    404: "NOT_FOUND", 405: "METHOD_NOT_ALLOWED", 409: "STATE_CONFLICT",
    415: "UNSUPPORTED_MEDIA_TYPE", 422: "VALIDATION_ERROR", 429: "RATE_LIMITED",
    500: "INTERNAL_ERROR", 503: "SERVICE_UNAVAILABLE",
}
logger = logging.getLogger("zhiyu.http")


def error_response(request, status, code, message, *, fields=None, headers=None):
    body = ErrorResponse(code=code, message=message, requestId=request.state.request_id, fieldErrors=fields)
    return JSONResponse(body.model_dump(exclude_none=True), status_code=status, headers=headers)


def install_error_handlers(app: FastAPI) -> None:
    @app.exception_handler(HTTPException)
    async def http_error(request: Request, exc: HTTPException):
        if exc.__cause__ is not None:
            request.state.error_type = type(exc.__cause__).__name__
        return error_response(request, exc.status_code, HTTP_CODES.get(exc.status_code, "HTTP_ERROR"),
                              str(exc.detail), headers=exc.headers)

    @app.exception_handler(RequestValidationError)
    async def validation_error(request: Request, exc: RequestValidationError):
        errors = exc.errors()
        if any(error["type"] == "json_invalid" for error in errors):
            return error_response(request, 400, "MALFORMED_REQUEST", "请求体不是有效的 JSON。")
        fields = [
            FieldError(field=".".join(map(str, error["loc"][1:])) or str(error["loc"][0]),
                       message="缺少必填字段。" if error["type"] == "missing" else "字段值无效。")
            for error in errors
        ]
        return error_response(request, 422, "VALIDATION_ERROR", "请检查提交内容。", fields=fields)

    @app.middleware("http")
    async def trace_request(request: Request, call_next):
        started = perf_counter()
        request.state.request_id = uuid4().hex
        fields = {"requestId": request.state.request_id, "method": request.method}
        try:
            response = await call_next(request)
        except Exception as exc:
            # Capture the call site without logging exception values or request bodies.
            fields["errorType"] = type(exc).__name__
            frames = traceback.extract_tb(exc.__traceback__)
            fields["location"] = f"{frames[-1].filename}:{frames[-1].lineno}"
            response = error_response(request, 500, "INTERNAL_ERROR", "服务内部错误。")
        response.headers["X-Request-ID"] = request.state.request_id
        if hasattr(request.state, "error_type"):
            fields["errorType"] = request.state.error_type
        fields.update(route=getattr(request.scope.get("route"), "path", None),
                      status=response.status_code, durationMs=round((perf_counter() - started) * 1000, 2))
        level = logging.ERROR if response.status_code >= 500 else logging.INFO
        logger.log(level, "http_request", extra={"fields": fields})
        return response
