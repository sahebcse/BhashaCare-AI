import subprocess
out = subprocess.run(
    ["wmic", "process", "where", "name='node.exe'", "get",
     "ProcessId,CommandLine", "/format:list"],
    capture_output=True, text=True)
print(out.stdout[:3000])
print("ERR:", out.stderr[:500])
