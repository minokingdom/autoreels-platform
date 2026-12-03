# 한국어 녹음 시각 정렬

기본 Google Chirp·Airy 성우는 문장별 MP3를 생성한다. AWS에서 같은 호스트의 정렬기를 켜면 확정한 대본을 음성과 대조해 어절 시작 시각을 반환한다. 휴대폰은 잘라 낸 무음과 재생 속도를 반영해 전체 녹음의 시간으로 바꾼다. WaveNet은 합성 시 SSML 표시 시각을 사용한다. 어절 정보가 없으면 실제 녹음의 쉼과 문장 길이로 어절 시각을 추정한다.

정렬기는 Python 3.12와 uv로 실행한다. 서비스 계정으로 모델을 한 번 내려받은 뒤 같은 계정으로 실행한다.

```sh
uv run --python 3.12 --with faster-whisper==1.2.1 python -c "from faster_whisper.utils import download_model; download_model('small')"
uv run --python 3.12 scripts/narration-align.py
```

정렬기는 127.0.0.1:18764에서 요청을 한 개씩 처리한다. 운영 시 프로세스 관리자로 실행하고 오토릴스 서버 환경에 `AR_NARRATION_ALIGN=1`을 설정한다. 별도 모델 경로는 `AR_ALIGN_MODEL`로 지정할 수 있다. 정렬기가 꺼져 있거나 처리 중이거나 4.5초 안에 응답하지 않으면 원래 녹음으로 제작을 계속한다. 대본과 녹음은 정렬기에 저장하지 않는다.

메모리 2GB인 운영 AWS는 다국어 base 모델과 `scripts/autoreels-narration-align.service`를 사용한다. 서비스 파일은 운영 릴리스의 스크립트를 읽으며, 가상환경과 모델은 릴리스 밖의 `/srv/autoreels-align`에 둔다.
