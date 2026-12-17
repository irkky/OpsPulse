import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles

from .api import router
from .ingestion import ROOT, load_dataset


@asynccontextmanager
async def lifespan(app: FastAPI):
    app.state.dataset = load_dataset()
    yield


app = FastAPI(title="OpsPulse", lifespan=lifespan)
app.include_router(router)


@app.exception_handler(Exception)
async def unexpected(request: Request, exc: Exception):
    logging.getLogger("uvicorn.error").exception("Failed request to %s", request.url.path)
    return JSONResponse(status_code=500, content={"detail": "Unable to process request."})


dist = ROOT / "frontend" / "dist"
if dist.is_dir():
    app.mount("/", StaticFiles(directory=dist, html=True), name="dashboard")
