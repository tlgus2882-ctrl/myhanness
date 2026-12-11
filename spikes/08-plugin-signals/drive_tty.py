# usage: SPIKE_LOG=<file> python3 drive_tty.py <plugin-dir> [extra claude args...]
# Runs an interactive claude in a pseudo-terminal with only the plugin's settings (no user/project settings),
# asks one short question, then exits. Checks whether the plugin's settings.json statusLine is ever called.
import os, pty, select, sys, time
plugin = sys.argv[1]
pid, fd = pty.fork()
if pid == 0:
    os.execvp('claude', ['claude', '--model', 'haiku', '--setting-sources', '', '--plugin-dir', plugin] + sys.argv[2:])
def pump(sec):
    end = time.time() + sec
    while time.time() < end:
        r, _, _ = select.select([fd], [], [], 0.2)
        if r:
            try: os.read(fd, 65536)
            except OSError: return
pump(8)
for ch in 'say hi in three words': os.write(fd, ch.encode()); time.sleep(0.03)
time.sleep(0.5); os.write(fd, b'\r')
pump(25)
os.write(fd, b'/exit'); time.sleep(0.5); os.write(fd, b'\r'); pump(3)
try: os.kill(pid, 9)
except ProcessLookupError: pass
