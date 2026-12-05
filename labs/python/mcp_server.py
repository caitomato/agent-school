import json
import sys
from lab import mcp_response

for line in sys.stdin:
    try:
        response = mcp_response(json.loads(line))
    except (ValueError, TypeError):
        response = {"jsonrpc": "2.0", "id": None, "error": {"code": -32700, "message": "Parse error"}}
    if response is not None:
        print(json.dumps(response), flush=True)
