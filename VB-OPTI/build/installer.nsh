!macro customInstall
  ; Crée le dossier de téléchargements de VB OPTI
  CreateDirectory "$PROFILE\Downloads\VB OPTI Downloads"
!macroend
!macro customUnInstall
  nsExec::Exec 'schtasks /Delete /TN "VB OPTI" /F'
  ; RMDir sans /r : ne supprime le dossier que s'il est vide (tes fichiers sont gardés)
  RMDir "$PROFILE\Downloads\VB OPTI Downloads"
!macroend
