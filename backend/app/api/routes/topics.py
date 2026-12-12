import sqlite3

from fastapi import APIRouter, Depends, HTTPException, status

from app.db.database import get_connection
from app.schemas.topics import (
    KnowledgeGraphRead,
    TopicDetailRead,
    TopicIdentificationRead,
    TopicListRead,
    TopicPrerequisiteListRead,
    TopicPrerequisiteRead,
    TopicRead,
)
from app.services.prerequisites import (
    PrerequisiteCycleError,
    detect_topic_prerequisites,
    get_topic_prerequisites,
)
from app.services.topic_analysis import get_topic, identify_topics_for_material, list_topics

router = APIRouter(tags=["topics"])


@router.post(
    "/materials/{material_id}/topics/identify",
    response_model=TopicIdentificationRead,
    responses={
        404: {"description": "Material not found"},
        409: {"description": "Document text has not been extracted"},
        422: {"description": "No recognizable topics found"},
    },
    summary="Identify rule-based topics from a material's extracted chunks",
)
def identify_material_topics(
    material_id: str,
    connection: sqlite3.Connection = Depends(get_connection),
) -> TopicIdentificationRead:
    material = connection.execute(
        "SELECT id, extraction_status FROM materials WHERE id = ?",
        (material_id,),
    ).fetchone()
    if material is None:
        raise HTTPException(status_code=404, detail="Material not found")
    if material["extraction_status"] != "completed":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Material text must be extracted before topic identification.",
        )

    items = identify_topics_for_material(connection, material_id)
    if not items:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="No recognizable topics or useful section headings were found.",
        )
    try:
        detect_topic_prerequisites(connection)
    except PrerequisiteCycleError as error:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=str(error),
        ) from error
    return TopicIdentificationRead(
        material_id=material_id,
        method="rule_based",
        identified_count=len(items),
        items=items,
    )


@router.get("/topics", response_model=TopicListRead, summary="List identified topics")
def get_topics(
    connection: sqlite3.Connection = Depends(get_connection),
) -> TopicListRead:
    items = list_topics(connection)
    return TopicListRead(items=items, total=len(items))


@router.get(
    "/topics/{topic_id}",
    response_model=TopicDetailRead,
    responses={404: {"description": "Topic not found"}},
    summary="Get topic details, source references, and relationships",
)
def get_topic_details(
    topic_id: str,
    connection: sqlite3.Connection = Depends(get_connection),
) -> TopicDetailRead:
    topic = get_topic(connection, topic_id)
    if topic is None:
        raise HTTPException(status_code=404, detail="Topic not found")
    prerequisites, dependants = get_topic_prerequisites(connection, topic_id)
    return TopicDetailRead(
        **topic,
        prerequisite_topic_ids=prerequisites,
        dependent_topic_ids=dependants,
    )


@router.post(
    "/topics/prerequisites/detect",
    response_model=TopicPrerequisiteListRead,
    responses={409: {"description": "Existing prerequisite graph contains a cycle"}},
    summary="Infer and validate topic prerequisite relationships",
)
def detect_prerequisites(
    connection: sqlite3.Connection = Depends(get_connection),
) -> TopicPrerequisiteListRead:
    try:
        edges = detect_topic_prerequisites(connection)
    except PrerequisiteCycleError as error:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=str(error),
        ) from error
    items = [TopicPrerequisiteRead(**edge) for edge in edges]
    return TopicPrerequisiteListRead(items=items, total=len(items))


@router.get(
    "/knowledge-graph",
    response_model=KnowledgeGraphRead,
    summary="Get all topic nodes and prerequisite edges",
)
def get_knowledge_graph(
    connection: sqlite3.Connection = Depends(get_connection),
) -> KnowledgeGraphRead:
    try:
        detect_topic_prerequisites(connection)
    except PrerequisiteCycleError as error:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=str(error),
        ) from error

    topics = list_topics(connection)
    edges = connection.execute(
        """
        SELECT topic_id, prerequisite_topic_id
        FROM topic_prerequisites
        ORDER BY topic_id, prerequisite_topic_id
        """
    ).fetchall()
    return KnowledgeGraphRead(
        nodes=[TopicRead(**topic) for topic in topics],
        edges=[TopicPrerequisiteRead(**dict(edge)) for edge in edges],
    )
