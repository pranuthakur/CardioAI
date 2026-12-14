$ErrorActionPreference = 'Stop'

Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
[System.Windows.Forms.Application]::EnableVisualStyles()

$projectRoot = Split-Path -Parent $PSScriptRoot
$envPath = Join-Path $projectRoot '.env.local'
$recipientPath = Join-Path $projectRoot '.resend-test-recipient'
$dialogTitle = 'CardioAI ' + [char]0x2014 + ' Resend Configuration'

function Save-CardioAIResendConfiguration {
    [CmdletBinding()]
    param(
        [Parameter(Mandatory = $true)][string]$EnvironmentPath,
        [Parameter(Mandatory = $true)][string]$RecipientPath,
        [Parameter(Mandatory = $true)][string]$ApiKey,
        [Parameter(Mandatory = $true)][string]$TestRecipient
    )

    if (-not (Test-Path -LiteralPath $EnvironmentPath -PathType Leaf)) {
        throw 'The existing environment file is unavailable.'
    }
    if ((Get-Item -LiteralPath $EnvironmentPath).IsReadOnly) {
        throw 'The environment file is read-only.'
    }

    $directory = Split-Path -Parent $EnvironmentPath
    $nonce = [guid]::NewGuid().ToString('N')
    $tempEnvironmentPath = Join-Path $directory ('.env.local.' + $nonce + '.tmp')
    $environmentBackupPath = Join-Path $directory ('.env.local.' + $nonce + '.bak')
    $tempRecipientPath = Join-Path $directory ('.resend-test-recipient.' + $nonce + '.tmp')
    $recipientBackupPath = Join-Path $directory ('.resend-test-recipient.' + $nonce + '.bak')
    $rollbackPath = Join-Path $directory ('.env.local.' + $nonce + '.rollback')
    $environmentReplaced = $false

    try {
        $lines = New-Object 'System.Collections.Generic.List[string]'
        foreach ($line in [System.IO.File]::ReadAllLines($EnvironmentPath)) {
            if ($line -notmatch '^\s*(RESEND_API_KEY|EMAIL_FROM)\s*=') {
                $lines.Add($line)
            }
        }
        $lines.Add("RESEND_API_KEY=$ApiKey")
        $lines.Add('EMAIL_FROM="CardioAI <onboarding@resend.dev>"')

        $utf8WithoutBom = New-Object System.Text.UTF8Encoding($false)
        [System.IO.File]::WriteAllLines($tempEnvironmentPath, $lines, $utf8WithoutBom)
        [System.IO.File]::WriteAllText($tempRecipientPath, $TestRecipient, $utf8WithoutBom)

        # A non-null backup path is required by Windows/.NET Framework.
        [System.IO.File]::Replace($tempEnvironmentPath, $EnvironmentPath, $environmentBackupPath)
        $environmentReplaced = $true
        if (Test-Path -LiteralPath $RecipientPath -PathType Leaf) {
            [System.IO.File]::Replace($tempRecipientPath, $RecipientPath, $recipientBackupPath)
        }
        else {
            [System.IO.File]::Move($tempRecipientPath, $RecipientPath)
        }
    }
    catch {
        if ($environmentReplaced -and (Test-Path -LiteralPath $environmentBackupPath -PathType Leaf)) {
            try { [System.IO.File]::Replace($environmentBackupPath, $EnvironmentPath, $rollbackPath) } catch { }
        }
        throw
    }
    finally {
        foreach ($temporaryPath in @($tempEnvironmentPath, $environmentBackupPath, $tempRecipientPath, $recipientBackupPath, $rollbackPath)) {
            if (Test-Path -LiteralPath $temporaryPath -PathType Leaf) {
                try { [System.IO.File]::Delete($temporaryPath) } catch { }
            }
        }
    }
}

if ((Resolve-Path -LiteralPath $projectRoot).Path -ne 'C:\Users\Jatin Thakur\Downloads\CardioAI') {
    [System.Windows.Forms.MessageBox]::Show('Run this helper from the original CardioAI project directory.', $dialogTitle, 'OK', 'Error') | Out-Null
    exit 1
}
if (-not (Test-Path -LiteralPath $envPath -PathType Leaf)) {
    [System.Windows.Forms.MessageBox]::Show('The existing .env.local file was not found. No environment file was created.', $dialogTitle, 'OK', 'Error') | Out-Null
    exit 1
}
$null = git -C $projectRoot check-ignore -q -- .env.local 2>$null
$ignoreExitCode = $LASTEXITCODE
if ($ignoreExitCode -ne 0) {
    [System.Windows.Forms.MessageBox]::Show('.env.local must be ignored by Git before it can be modified.', $dialogTitle, 'OK', 'Error') | Out-Null
    exit 1
}
$trackedFiles = @(git -C $projectRoot ls-files -- .env.local 2>$null)
$trackingExitCode = $LASTEXITCODE
if ($trackingExitCode -ne 0 -or $trackedFiles.Count -gt 0) {
    [System.Windows.Forms.MessageBox]::Show('.env.local is tracked or Git could not verify its status. Refusing to modify it.', $dialogTitle, 'OK', 'Error') | Out-Null
    exit 1
}

$form = New-Object System.Windows.Forms.Form
$form.Text = $dialogTitle
$form.StartPosition = 'CenterScreen'
$form.FormBorderStyle = 'FixedDialog'
$form.MaximizeBox = $false
$form.MinimizeBox = $false
$form.ShowInTaskbar = $true
$form.ClientSize = New-Object System.Drawing.Size(540, 300)
$form.Font = New-Object System.Drawing.Font('Segoe UI', 9)

$title = New-Object System.Windows.Forms.Label
$title.Text = 'Configure real password reset email delivery'
$title.Location = New-Object System.Drawing.Point(24, 20)
$title.Size = New-Object System.Drawing.Size(490, 24)
$title.Font = New-Object System.Drawing.Font('Segoe UI Semibold', 11)
$form.Controls.Add($title)

$keyLabel = New-Object System.Windows.Forms.Label
$keyLabel.Text = 'Resend API Key'
$keyLabel.Location = New-Object System.Drawing.Point(26, 62)
$keyLabel.Size = New-Object System.Drawing.Size(475, 20)
$form.Controls.Add($keyLabel)

$keyBox = New-Object System.Windows.Forms.TextBox
$keyBox.Location = New-Object System.Drawing.Point(26, 84)
$keyBox.Size = New-Object System.Drawing.Size(486, 26)
$keyBox.Anchor = 'Top, Left, Right'
$keyBox.UseSystemPasswordChar = $true
$form.Controls.Add($keyBox)

$showKey = New-Object System.Windows.Forms.CheckBox
$showKey.Text = 'Show API key'
$showKey.Location = New-Object System.Drawing.Point(26, 115)
$showKey.Size = New-Object System.Drawing.Size(160, 24)
$showKey.Add_CheckedChanged({ $keyBox.UseSystemPasswordChar = -not $showKey.Checked }.GetNewClosure())
$form.Controls.Add($showKey)

$emailLabel = New-Object System.Windows.Forms.Label
$emailLabel.Text = 'Resend Registered Email (test recipient)'
$emailLabel.Location = New-Object System.Drawing.Point(26, 151)
$emailLabel.Size = New-Object System.Drawing.Size(475, 20)
$form.Controls.Add($emailLabel)

$emailBox = New-Object System.Windows.Forms.TextBox
$emailBox.Location = New-Object System.Drawing.Point(26, 173)
$emailBox.Size = New-Object System.Drawing.Size(486, 26)
$emailBox.Anchor = 'Top, Left, Right'
$form.Controls.Add($emailBox)

# TextBox supports Ctrl+V natively. The explicit menu also provides right-click
# paste for both Windows PowerShell 5.1 and PowerShell 7.
foreach ($box in @($keyBox, $emailBox)) {
    $menu = New-Object System.Windows.Forms.ContextMenuStrip
    foreach ($itemName in @('Cut', 'Copy', 'Paste', 'Select All')) {
        $item = New-Object System.Windows.Forms.ToolStripMenuItem($itemName)
        $contextBox = $box
        $contextAction = $itemName
        $item.Add_Click({
            switch ($contextAction) {
                'Cut' { $contextBox.Cut() }
                'Copy' { $contextBox.Copy() }
                'Paste' { $contextBox.Paste() }
                'Select All' { $contextBox.SelectAll() }
            }
        }.GetNewClosure())
        [void]$menu.Items.Add($item)
    }
    $box.ContextMenuStrip = $menu
}

$saveButton = New-Object System.Windows.Forms.Button
$saveButton.Text = 'Save Configuration'
$saveButton.Location = New-Object System.Drawing.Point(267, 230)
$saveButton.Size = New-Object System.Drawing.Size(145, 36)
$saveButton.Anchor = 'Bottom, Right'
$saveButton.DialogResult = [System.Windows.Forms.DialogResult]::None
$form.Controls.Add($saveButton)

$cancelButton = New-Object System.Windows.Forms.Button
$cancelButton.Text = 'Cancel'
$cancelButton.Location = New-Object System.Drawing.Point(422, 230)
$cancelButton.Size = New-Object System.Drawing.Size(90, 36)
$cancelButton.Anchor = 'Bottom, Right'
$cancelButton.DialogResult = [System.Windows.Forms.DialogResult]::Cancel
$form.Controls.Add($cancelButton)
$form.CancelButton = $cancelButton
$form.AcceptButton = $saveButton

$saveHandler = {
    $apiKey = $keyBox.Text.Trim()
    $testRecipient = $emailBox.Text.Trim()
    if (-not $apiKey -or $apiKey -eq 'YOUR_RESEND_API_KEY' -or $apiKey -match '\s|[\r\n]') {
        [System.Windows.Forms.MessageBox]::Show('Enter a valid Resend API key. The value was not saved.', $dialogTitle, 'OK', 'Warning') | Out-Null
        return
    }
    if ($testRecipient -notmatch '^[^\s@]+@[^\s@]+\.[^\s@]+$') {
        [System.Windows.Forms.MessageBox]::Show('Enter a valid registered email address. The value was not saved.', $dialogTitle, 'OK', 'Warning') | Out-Null
        return
    }

    try {
        Save-CardioAIResendConfiguration -EnvironmentPath $envPath -RecipientPath $recipientPath -ApiKey $apiKey -TestRecipient $testRecipient
        $keyBox.Clear()
        $emailBox.Clear()
        [System.Windows.Forms.MessageBox]::Show('Resend configuration saved locally. Restart Next.js before testing delivery.', $dialogTitle, 'OK', 'Information') | Out-Null
        $form.DialogResult = [System.Windows.Forms.DialogResult]::OK
        $form.Close()
    }
    catch {
        $keyBox.Clear()
        $exception = $_.Exception
        $safeMessage = [string]$exception.Message
        foreach ($sensitiveValue in @($apiKey, $testRecipient)) {
            if (-not [string]::IsNullOrEmpty($sensitiveValue)) {
                $safeMessage = $safeMessage.Replace($sensitiveValue, '[redacted]')
            }
        }
        $safeMessage = [regex]::Replace($safeMessage, '(?i)\bre_[A-Za-z0-9_-]+\b', '[redacted key]')
        $safeMessage = [regex]::Replace($safeMessage, '(?i)\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b', '[redacted email]')
        $safeMessage = [regex]::Replace($safeMessage, '[\r\n\t]+', ' ').Trim()
        if ($safeMessage.Length -gt 220) { $safeMessage = $safeMessage.Substring(0, 220) }
        $diagnostic = '{0}: {1}' -f $exception.GetType().Name, $safeMessage
        [System.Windows.Forms.MessageBox]::Show(('Could not save configuration. Unrelated environment entries are preserved. Diagnostic: ' + $diagnostic), $dialogTitle, 'OK', 'Error') | Out-Null
    }
    finally {
        $apiKey = $null
        $testRecipient = $null
    }
}.GetNewClosure()
$saveButton.Add_Click($saveHandler)

try {
    [void]$form.ShowDialog()
}
finally {
    $keyBox.Clear()
    $emailBox.Clear()
    $form.Dispose()
}
