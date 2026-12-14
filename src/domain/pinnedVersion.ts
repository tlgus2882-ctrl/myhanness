/** 설치 명령에서 고정된 패키지 버전을 읽는다. 옵션(-로 시작)은 보지 않고, @가 맨 앞이 아닌 마지막 인자의 마지막 @ 뒤가 버전이다. */
export function pinnedVersion(argv: string[]): string | undefined {
  const pkg = argv.filter(a => !a.startsWith('-') && a.lastIndexOf('@') > 0).at(-1);
  return pkg?.slice(pkg.lastIndexOf('@') + 1);
}
