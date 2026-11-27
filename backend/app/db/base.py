"""业务 ORM 模型与 Alembic 共用的声明基类。"""

from sqlalchemy.orm import DeclarativeBase


class Base(DeclarativeBase):
    """知屿 ORM 模型基类。"""
