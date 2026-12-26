[Setup]
AppId=com.kdmv.pets
AppName=Po
AppVersion={#AppVersion}
DefaultDirName={localappdata}\Programs\Po
PrivilegesRequired=lowest
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
DisableDirPage=no
WizardStyle=modern
OutputBaseFilename=Po-Setup-{#AppVersion}-x64
UninstallDisplayIcon={app}\Po.exe
Compression=lzma2/fast
SolidCompression=yes

[Tasks]
Name: "desktopicon"; Description: "{cm:CreateDesktopIcon}"; Flags: unchecked

[Files]
Source: "{#SourceDir}\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs

[Icons]
Name: "{userprograms}\Po"; Filename: "{app}\Po.exe"; AppUserModelID: "KdmvPets"
Name: "{userdesktop}\Po"; Filename: "{app}\Po.exe"; Tasks: desktopicon; AppUserModelID: "KdmvPets"

[Run]
Filename: "{app}\Po.exe"; Description: "Launch Po"; Flags: nowait postinstall skipifsilent
