from __future__ import annotations

from datetime import datetime
from typing import List, Optional

from pydantic import BaseModel, Field


class ViewState(BaseModel):
    scale: float = 1.0
    tx: float = 0.0
    ty: float = 0.0
    lod: int = 4


class ControlPoint(BaseModel):
    x: float
    y: float


class Node(BaseModel):
    id: str
    x: float
    y: float
    page: str
    title: Optional[str] = None
    death: bool = False
    notes: Optional[str] = None
    treasure: bool = False


class Edge(BaseModel):
    id: str
    sourceId: str
    targetId: str
    label: Optional[str] = None
    bend: Optional[ControlPoint] = None


class NodeGeometryPatch(BaseModel):
    id: str
    x: float
    y: float


class EdgeGeometryPatch(BaseModel):
    id: str
    bend: Optional[ControlPoint] = None


class GeometryPatch(BaseModel):
    nodes: List[NodeGeometryPatch] = Field(default_factory=list)
    edges: List[EdgeGeometryPatch] = Field(default_factory=list)


class Adventure(BaseModel):
    id: Optional[str] = None
    name: str
    nodes: List[Node] = Field(default_factory=list)
    edges: List[Edge] = Field(default_factory=list)
    updatedAt: Optional[datetime] = None
    view: ViewState = Field(default_factory=ViewState)


class AdventureSummary(BaseModel):
    id: str
    name: str
    updatedAt: datetime


class EdgeLogEvent(BaseModel):
    sourceId: str
    targetId: str
    createdAt: datetime = Field(default_factory=datetime.utcnow)
