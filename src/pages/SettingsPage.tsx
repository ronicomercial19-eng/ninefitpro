import { AppRelease } from "@/components/AppRelease";
import { useState, useEffect, useRef } from "react";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAuth } from "@/contexts/AuthContext";
import { useTheme } from "next-themes";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { User, Bell, Lock, Palette, Save, Camera, Check } from "lucide-react";

const DEFAULT_NOTIFICATIONS = {
  email: true,
  push: true,
  sms: false,
  newStudent: true,
  paymentReminder: true,
};

export default function SettingsPage() {
  const { profile, user } = useAuth();
  const { theme, setTheme } = useTheme();
  const [loading, setLoading] = useState(false);
  const [savingNotifications, setSavingNotifications] = useState(false);
  const [avatar,setAvatar]=useState<string|null>(null);
  const [savingAvatar,setSavingAvatar]=useState(false);
  const avatarInput=useRef<HTMLInputElement>(null),avatarLock=useRef(false);
  const [formData, setFormData] = useState({
    full_name: profile?.full_name || "",
    email: user?.email || "",
    phone: profile?.phone || "",
  });
  const [notifications, setNotifications] = useState(DEFAULT_NOTIFICATIONS);
  const [savedProfile, setSavedProfile] = useState<{ full_name: string; phone: string } | null>(null);
  const [savedNotifications, setSavedNotifications] = useState(DEFAULT_NOTIFICATIONS);
  const profileBaseline = savedProfile ?? { full_name: profile?.full_name || "", phone: profile?.phone || "" };
  const profileDirty = formData.full_name !== profileBaseline.full_name || formData.phone !== profileBaseline.phone;
  const notificationsDirty = JSON.stringify(notifications) !== JSON.stringify(savedNotifications);

  // QA (15/09): antes essas preferências viviam só em useState — "Salvar
  // Preferências" mostrava um toast falso sem gravar nada. Agora persiste em
  // profiles.notification_preferences.
  useEffect(() => {
    if (!user?.id) return;
    supabase
      .from("profiles")
      .select("notification_preferences,avatar_url")
      .eq("user_id", user.id)
      .maybeSingle()
      .then(({ data, error }) => {
        if(!error)setAvatar(data?.avatar_url||null);
        if (!error && data?.notification_preferences) {
          const loaded = {
            ...DEFAULT_NOTIFICATIONS,
            ...(data.notification_preferences as any),
          };
          setNotifications(loaded);
          setSavedNotifications(loaded);
        }
      });
  }, [user?.id]);

  async function saveAvatar(file?:File){
    if(!file||!user||avatarLock.current)return;
    if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>4*1024*1024){toast.error('Escolha uma foto JPG, PNG ou WebP de até 4 MB.');return;}
    const owner=user.id;avatarLock.current=true;setSavingAvatar(true);
    try{
      const extension={'image/jpeg':'jpg','image/png':'png','image/webp':'webp'}[file.type];
      const path=`${owner}/profile.${extension}`;
      const uploaded=await supabase.storage.from('avatars').upload(path,file,{upsert:true,contentType:file.type,cacheControl:'60'});if(uploaded.error)throw uploaded.error;
      const url=supabase.storage.from('avatars').getPublicUrl(path).data.publicUrl+`?v=${Date.now()}`;
      const saved=await supabase.from('profiles').update({avatar_url:url}).eq('user_id',owner).select('user_id').single();if(saved.error)throw saved.error;
      setAvatar(url);window.dispatchEvent(new Event('9fit:profile-updated'));toast.success('Foto do perfil salva.');
    }catch{toast.error('Não foi possível confirmar a foto do perfil. Tente novamente.');}
    finally{avatarLock.current=false;setSavingAvatar(false);if(avatarInput.current)avatarInput.current.value='';}
  }

  const handleSaveNotifications = async () => {
    if (!user?.id) return;
    setSavingNotifications(true);
    const { error } = await supabase
      .from("profiles")
      .update({ notification_preferences: notifications })
      .eq("user_id", user.id)
      .select("user_id")
      .single();
    setSavingNotifications(false);

    if (error) {
      toast.error("Erro ao salvar preferências: " + error.message);
      return;
    }
    setSavedNotifications(notifications);
    toast.success("Preferências salvas!");
  };

  const handleProfileUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    try {
      const { error } = await supabase
        .from("profiles")
        .update({
          full_name: formData.full_name,
          phone: formData.phone,
        })
        .eq("user_id", user?.id || "")
        .select("user_id")
        .single();

      if (error) throw error;

      setSavedProfile({ full_name: formData.full_name, phone: formData.phone });
      window.dispatchEvent(new Event("9fit:profile-updated"));
      toast.success("Perfil atualizado com sucesso!");
    } catch (error: any) {
      toast.error("Erro ao atualizar perfil: " + error.message);
    } finally {
      setLoading(false);
    }
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    const form = e.target as HTMLFormElement;
    const newPassword = (
      form.elements.namedItem("new_password") as HTMLInputElement
    ).value;
    const confirmPassword = (
      form.elements.namedItem("confirm_password") as HTMLInputElement
    ).value;

    if (newPassword !== confirmPassword) {
      toast.error("As senhas não coincidem");
      return;
    }

    setLoading(true);

    try {
      const { error } = await supabase.auth.updateUser({
        password: newPassword,
      });

      if (error) throw error;

      toast.success("Senha alterada com sucesso!");
      form.reset();
    } catch (error: any) {
      toast.error("Erro ao alterar senha: " + error.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold text-foreground">Configurações</h1>
        <p className="text-muted-foreground">
          Gerencie suas preferências e configurações da conta
        </p>
      </div>

      <AppRelease />
      <Tabs defaultValue="profile" className="w-full">
        <TabsList className="grid w-full grid-cols-4 lg:w-auto lg:inline-grid">
          <TabsTrigger value="profile" className="flex items-center gap-2">
            <User className="w-4 h-4" />
            <span className="hidden sm:inline">Perfil</span>
          </TabsTrigger>
          <TabsTrigger
            value="notifications"
            className="flex items-center gap-2"
          >
            <Bell className="w-4 h-4" />
            <span className="hidden sm:inline">Notificações</span>
          </TabsTrigger>
          <TabsTrigger value="security" className="flex items-center gap-2">
            <Lock className="w-4 h-4" />
            <span className="hidden sm:inline">Segurança</span>
          </TabsTrigger>
          <TabsTrigger value="appearance" className="flex items-center gap-2">
            <Palette className="w-4 h-4" />
            <span className="hidden sm:inline">Aparência</span>
          </TabsTrigger>
        </TabsList>

        <TabsContent value="profile" className="mt-6">
          <Card>
            <CardHeader>
              <CardTitle>Informações do Perfil</CardTitle>
              <CardDescription>
                Atualize suas informações pessoais
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleProfileUpdate} className="space-y-6">
                <div className="flex items-center gap-6">
                  <div className="w-20 h-20 overflow-hidden bg-primary rounded-full flex items-center justify-center">
                    {avatar?<img src={avatar} alt="Sua foto de perfil" className="h-full w-full object-cover"/>:<span className="text-2xl font-bold text-primary-foreground">
                      {formData.full_name?.charAt(0)?.toUpperCase() || "U"}
                    </span>}
                  </div>
                  <input ref={avatarInput} className="sr-only" type="file" accept="image/jpeg,image/png,image/webp" aria-label="Selecionar foto pública do perfil" disabled={savingAvatar} onChange={event=>void saveAvatar(event.target.files?.[0])}/>
                  <Button type="button" variant="outline" className="gap-2" disabled={savingAvatar} onClick={()=>avatarInput.current?.click()}>
                    <Camera className="w-4 h-4" />
                    {savingAvatar?'Salvando foto…':'Alterar Foto'}
                  </Button>
                </div>

                <p className="text-xs text-muted-foreground">Foto pública do perfil · JPG, PNG ou WebP, até 4 MB.</p>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="full_name">Nome Completo</Label>
                    <Input
                      id="full_name"
                      value={formData.full_name}
                      onChange={(e) =>
                        setFormData({ ...formData, full_name: e.target.value })
                      }
                      placeholder="Seu nome completo"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="email">Email</Label>
                    <Input
                      id="email"
                      type="email"
                      value={formData.email}
                      disabled
                      className="bg-muted"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="phone">Telefone</Label>
                    <Input
                      id="phone"
                      value={formData.phone}
                      onChange={(e) =>
                        setFormData({ ...formData, phone: e.target.value })
                      }
                      placeholder="(11) 99999-9999"
                    />
                  </div>
                </div>

                <Button type="submit" disabled={loading || !profileDirty} className="gap-2">
                  <Save className="w-4 h-4" />
                  {loading ? "Salvando..." : profileDirty ? "Salvar Alterações" : "Sem alterações para salvar"}
                </Button>
              </form>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="notifications" className="mt-6">
          <Card>
            <CardHeader>
              <CardTitle>Preferências de Notificação</CardTitle>
              <CardDescription>
                Escolha como deseja receber notificações
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="space-y-4">
                <h4 className="font-medium">Canais de Notificação</h4>
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <Label>Notificações por Email</Label>
                      <p className="text-sm text-muted-foreground">
                        Receba atualizações por email
                      </p>
                    </div>
                    <Switch
                      checked={notifications.email}
                      onCheckedChange={(checked) =>
                        setNotifications({ ...notifications, email: checked })
                      }
                    />
                  </div>
                  <div className="flex items-center justify-between">
                    <div>
                      <Label>Notificações Push</Label>
                      <p className="text-sm text-muted-foreground">
                        Notificações no navegador
                      </p>
                    </div>
                    <Switch
                      checked={notifications.push}
                      onCheckedChange={(checked) =>
                        setNotifications({ ...notifications, push: checked })
                      }
                    />
                  </div>
                  <div className="flex items-center justify-between">
                    <div>
                      <Label>Notificações SMS</Label>
                      <p className="text-sm text-muted-foreground">
                        Receba SMS importantes
                      </p>
                    </div>
                    <Switch
                      checked={notifications.sms}
                      onCheckedChange={(checked) =>
                        setNotifications({ ...notifications, sms: checked })
                      }
                    />
                  </div>
                </div>
              </div>

              <div className="space-y-4">
                <h4 className="font-medium">Tipos de Notificação</h4>
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <Label>Novo Aluno Cadastrado</Label>
                      <p className="text-sm text-muted-foreground">
                        Quando um novo aluno se cadastra
                      </p>
                    </div>
                    <Switch
                      checked={notifications.newStudent}
                      onCheckedChange={(checked) =>
                        setNotifications({
                          ...notifications,
                          newStudent: checked,
                        })
                      }
                    />
                  </div>
                  <div className="flex items-center justify-between">
                    <div>
                      <Label>Lembrete de Pagamento</Label>
                      <p className="text-sm text-muted-foreground">
                        Lembretes de pagamentos pendentes
                      </p>
                    </div>
                    <Switch
                      checked={notifications.paymentReminder}
                      onCheckedChange={(checked) =>
                        setNotifications({
                          ...notifications,
                          paymentReminder: checked,
                        })
                      }
                    />
                  </div>
                </div>
              </div>

              <Button
                onClick={handleSaveNotifications}
                disabled={savingNotifications || !notificationsDirty}
              >
                {savingNotifications ? "Salvando..." : notificationsDirty ? "Salvar Preferências" : "Sem alterações para salvar"}
              </Button>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="security" className="mt-6">
          <Card>
            <CardHeader>
              <CardTitle>Alterar Senha</CardTitle>
              <CardDescription>Atualize sua senha de acesso</CardDescription>
            </CardHeader>
            <CardContent>
              <form
                onSubmit={handlePasswordChange}
                className="space-y-4 max-w-md"
              >
                <div className="space-y-2">
                  <Label htmlFor="new_password">Nova Senha</Label>
                  <Input
                    id="new_password"
                    name="new_password"
                    type="password"
                    placeholder="Digite a nova senha"
                    minLength={6}
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="confirm_password">Confirmar Nova Senha</Label>
                  <Input
                    id="confirm_password"
                    name="confirm_password"
                    type="password"
                    placeholder="Confirme a nova senha"
                    minLength={6}
                    required
                  />
                </div>
                <Button type="submit" disabled={loading}>
                  {loading ? "Alterando..." : "Alterar Senha"}
                </Button>
              </form>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="appearance" className="mt-6">
          <Card>
            <CardHeader>
              <CardTitle>Aparência</CardTitle>
              <CardDescription>
                Personalize a aparência do sistema
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-6">
                <div className="space-y-4">
                  <h4 className="font-medium">Tema</h4>
                  {/* QA (15/09): botões sem onClick, tema nunca mudava de verdade.
                      Agora usam next-themes (ThemeProvider montado em main.tsx). */}
                  <div className="grid grid-cols-3 gap-4">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setTheme("light")}
                      className={`h-20 flex flex-col gap-2 relative ${theme === "light" ? "border-primary ring-1 ring-primary" : ""}`}
                    >
                      {theme === "light" && (
                        <Check className="w-3 h-3 text-primary absolute top-1.5 right-1.5" />
                      )}
                      <div className="w-8 h-8 rounded bg-white border"></div>
                      <span className="text-xs">Claro</span>
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setTheme("dark")}
                      className={`h-20 flex flex-col gap-2 relative ${theme === "dark" ? "border-primary ring-1 ring-primary" : ""}`}
                    >
                      {theme === "dark" && (
                        <Check className="w-3 h-3 text-primary absolute top-1.5 right-1.5" />
                      )}
                      <div className="w-8 h-8 rounded bg-slate-900"></div>
                      <span className="text-xs">Escuro</span>
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setTheme("system")}
                      className={`h-20 flex flex-col gap-2 relative ${theme === "system" ? "border-primary ring-1 ring-primary" : ""}`}
                    >
                      {theme === "system" && (
                        <Check className="w-3 h-3 text-primary absolute top-1.5 right-1.5" />
                      )}
                      <div className="w-8 h-8 rounded bg-gradient-to-r from-white to-slate-900"></div>
                      <span className="text-xs">Sistema</span>
                    </Button>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
