[Setup]
AppId=com.kdmv.pets
AppName=KdmvPets
AppVersion={#AppVersion}
DefaultDirName={localappdata}\Programs\KdmvPets
PrivilegesRequired=lowest
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
DisableDirPage=no
WizardStyle=modern
OutputBaseFilename=KdmvPets-Setup-{#AppVersion}-x64
UninstallDisplayIcon={app}\KdmvPets.exe
Compression=lzma2/fast
SolidCompression=yes

[Tasks]
Name: "desktopicon"; Description: "{cm:CreateDesktopIcon}"; Flags: unchecked

[Files]
Source: "{#SourceDir}\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs

[Icons]
Name: "{userprograms}\KdmvPets"; Filename: "{app}\KdmvPets.exe"; AppUserModelID: "KdmvPets"
Name: "{userdesktop}\KdmvPets"; Filename: "{app}\KdmvPets.exe"; Tasks: desktopicon; AppUserModelID: "KdmvPets"

[Run]
Filename: "{app}\KdmvPets.exe"; Description: "Launch KdmvPets"; Flags: nowait postinstall skipifsilent
