"use client";

import { useRef, useState, type ChangeEvent } from "react";
import { Camera, Loader2, Trash2 } from "lucide-react";
import { UserAvatar } from "@/components/shared/user-avatar";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  useRemoveAvatar,
  useUploadAvatar,
} from "@/features/auth/hooks/use-auth";
import {
  AVATAR_ACCEPT_ATTRIBUTE,
  validateAvatarFile,
} from "@/features/auth/utils/avatar-file";
import { useI18n } from "@/hooks/use-i18n";
import { getUserFriendlyErrorMessage } from "@/lib/errors/error-handler";
import { compressImage, toImageErrorKey } from "@/lib/images/compress-image";

interface AvatarUploaderProps {
  name: string;
  avatarUrl?: string | null;
}

/** Account avatar with "Change photo" / "Remove photo" actions. */
export function AvatarUploader({ name, avatarUrl }: AvatarUploaderProps) {
  const { lang, t } = useI18n();
  const inputRef = useRef<HTMLInputElement>(null);
  const uploadMutation = useUploadAvatar();
  const removeMutation = useRemoveAvatar();
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isPreparing, setIsPreparing] = useState(false);
  const isUploading = isPreparing || uploadMutation.isPending;
  const isBusy = isUploading || removeMutation.isPending;

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    // Reset so picking the same file again still fires `change`.
    event.target.value = "";
    if (!file || isBusy) return;

    const problem = validateAvatarFile(file);
    if (problem) {
      setErrorMsg(t(problem));
      return;
    }

    setErrorMsg(null);
    setIsPreparing(true);
    try {
      uploadMutation.mutate(await compressImage(file), {
        onError: (error) => setErrorMsg(getUserFriendlyErrorMessage(error, lang)),
      });
    } catch (error) {
      setErrorMsg(t(toImageErrorKey(error)));
    } finally {
      setIsPreparing(false);
    }
  };

  const handleRemove = () => {
    setErrorMsg(null);
    removeMutation.mutate(undefined, {
      onError: (error) => setErrorMsg(getUserFriendlyErrorMessage(error, lang)),
    });
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-4">
        <UserAvatar name={name} avatarUrl={avatarUrl} size="lg" />
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={inputRef}
              type="file"
              accept={AVATAR_ACCEPT_ATTRIBUTE}
              className="sr-only"
              tabIndex={-1}
              aria-label={t("account.avatarChange")}
              disabled={isBusy}
              onChange={handleFileChange}
            />
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={isBusy}
              onClick={() => inputRef.current?.click()}
            >
              {isUploading ? (
                <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Camera className="size-3.5" aria-hidden="true" />
              )}
              {isUploading
                ? t("account.avatarUploading")
                : t("account.avatarChange")}
            </Button>
            {avatarUrl ? (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={isBusy}
                onClick={handleRemove}
              >
                {removeMutation.isPending ? (
                  <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Trash2 className="size-3.5" aria-hidden="true" />
                )}
                {removeMutation.isPending
                  ? t("account.avatarRemoving")
                  : t("account.avatarRemove")}
              </Button>
            ) : null}
          </div>
          <p className="text-xs text-muted-foreground">
            {t("account.avatarHint")}
          </p>
        </div>
      </div>
      {errorMsg ? (
        <Alert variant="destructive">
          <AlertDescription>{errorMsg}</AlertDescription>
        </Alert>
      ) : null}
    </div>
  );
}
