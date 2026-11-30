$ErrorActionPreference='Stop'
$dir=Join-Path $env:LOCALAPPDATA 'AutoReelsMaker/brand-reference-worker'
$secret=ConvertTo-SecureString ([IO.File]::ReadAllText((Join-Path $dir 'signing-key.dpapi')))
$credential=[PSCredential]::new('worker',$secret)
$credential.GetNetworkCredential().Password | node (Join-Path $PSScriptRoot 'brand-ad-worker.cjs') @args
exit $LASTEXITCODE
