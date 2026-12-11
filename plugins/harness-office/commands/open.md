---
description: 하네스 오피스 앱을 띄우고 열 주소를 보여 준다
---

Bash로 아래 명령을 실행하세요. `CLAUDE_PROJECT_DIR`이 없으면 현재 폴더를 쓰세요.

```
node "${CLAUDE_PLUGIN_ROOT}/open.mjs" "${CLAUDE_PROJECT_DIR:-.}"
```

출력의 마지막 줄이 열 주소예요. 그 주소를 사용자에게 보여 주세요. 주소의 `code`는 한 번만 쓸 수 있으니, 다시 열려면 이 명령을 다시 실행하게 안내하세요.
