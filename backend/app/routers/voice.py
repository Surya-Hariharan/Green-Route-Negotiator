"""Spoken narration (web) and the three-step spoken-command flow (mobile)."""

from fastapi import APIRouter, Depends, File, Response, UploadFile

from app import schemas
from app.auth import caller, load_own_trip
from app.config import get_settings
from app.errors import ValidationError
from app.services import external, limits, voice

router = APIRouter(prefix="/api/v1", tags=["voice"])
MAX_AUDIO_BYTES = 8 * 1024 * 1024
_LIMITED = [Depends(caller), Depends(limits.provider)]


@router.get("/speech/status", response_model=schemas.SpeechStatusResponse)
def speech_status():
    settings = get_settings()
    on = bool(settings.elevenlabs_api_key)
    return schemas.SpeechStatusResponse(
        enabled=on, provider="elevenlabs" if on else None, voice_id=settings.elevenlabs_voice_id if on else None)


@router.post("/speech/narrate", responses={200: {"content": {"audio/mpeg": {}}}}, dependencies=_LIMITED)
async def speech_narrate(body: schemas.NarrateRequest):
    text = body.text.strip()
    if not text:
        raise ValidationError("text to narrate must not be empty")
    audio = await external.synthesize(text)
    return Response(audio, media_type="audio/mpeg", headers={
        "X-Speech-Provider": "elevenlabs", "X-Speech-Voice": get_settings().elevenlabs_voice_id,
        "X-Speech-Characters": str(len(text)), "Cache-Control": "no-store",
    })


@router.post("/voice/transcribe", response_model=schemas.Transcription, dependencies=_LIMITED)
async def transcribe(file: UploadFile = File(...)):
    audio = await file.read(MAX_AUDIO_BYTES + 1)
    if len(audio) > MAX_AUDIO_BYTES:
        raise ValidationError("Recording is too large. Keep spoken commands under a minute.")
    return schemas.Transcription(transcript=await external.transcribe(audio, file.filename or "utterance.m4a"))


@router.post("/voice/interpret", response_model=schemas.VoiceInterpretResponse, dependencies=_LIMITED)
async def interpret(body: schemas.VoiceInterpretRequest):
    return await voice.interpret(body)


@router.post("/voice/narrate", response_model=schemas.VoiceNarrationResponse, dependencies=[Depends(limits.provider)])
async def narrate(body: schemas.VoiceNarrationRequest, user_id: str = Depends(caller)):
    return await voice.narrate(load_own_trip(body.trip_id, user_id), body)


@router.get("/voice/speech/{clip_id}")
def clip(clip_id: str):
    return Response(voice.get_clip(clip_id), media_type="audio/mpeg")
