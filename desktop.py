"""Started only by the local Windows host. Never listens on a TCP port."""
import json
from pathlib import Path
import sys

sys.path.insert(0,str(Path(__file__).resolve().parent))
from lady.native import dispatch


def emit(kind,value):
    line=json.dumps({'type':kind,'text':value},ensure_ascii=False,separators=(',',':'))
    print(line,flush=True)


def main():
    try:
        line=sys.stdin.buffer.readline(16385)
        if len(line)>16384 or not line:
            raise ValueError('请求不完整或过长')
        dispatch(json.loads(line.decode('utf-8-sig')),emit)
        return 0
    except (ValueError,KeyError) as error:
        emit('error',str(error)[:200])
    except Exception as error:
        emit('error','本轮已停止，请检查组件和设备连接（'+type(error).__name__+'）')
    return 1


if __name__=='__main__':
    sys.exit(main())
