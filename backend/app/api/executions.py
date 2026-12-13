from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.deps import get_session_user
from app.core.rate_limit import check_rate_limit
from app.database.session import get_db
from app.models.user import User
from app.schemas.byok import PromptExecutionOut, PromptExecutionRequest
from app.services.provider_execution_service import execute_prompt

router = APIRouter(prefix="/executions", tags=["Provider executions"])


@router.post("", response_model=PromptExecutionOut, status_code=200)
async def create_execution(body: PromptExecutionRequest, user: User = Depends(get_session_user),
                           db: Session = Depends(get_db)):
    check_rate_limit(f"byok-execution:{user.id}", limit=10)
    return await execute_prompt(db, user.id, body)
