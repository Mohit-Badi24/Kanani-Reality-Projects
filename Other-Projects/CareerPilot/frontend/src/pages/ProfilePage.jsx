import { useEffect, useState } from "react";
import api from "../api/client";
import { Button } from "../components/ui/Button";
import { Card, CardBody, CardHeader } from "../components/ui/Card";
import {
  InputField,
  SelectField,
  TextareaField,
} from "../components/ui/FormFields";
import { useAuth } from "../context/AuthContext";
import { useTheme } from "../context/ThemeContext";
import { useToast } from "../context/ToastContext";

export function ProfilePage() {
  const { user, refreshUser } = useAuth();
  const { setTheme } = useTheme();
  const { showToast } = useToast();

  const [form, setForm] = useState({
    name: "",
    email: "",
    headline: "",
    careerObjective: "",
    institution: "",
    degree: "",
    fieldOfStudy: "",
    graduationYear: "",
    gpa: "",
    preferredRolesText: "",
    preferredLocationsText: "",
    profileSkillsText: "",
    themePreference: "light",
  });
  const [saving, setSaving] = useState(false);

  const [pwdForm, setPwdForm] = useState({
    currentPassword: "",
    newPassword: "",
    confirmPassword: "",
  });
  const [savingPwd, setSavingPwd] = useState(false);

  useEffect(() => {
    if (!user) return;
    setForm({
      name: user.name || "",
      email: user.email || "",
      headline: user.headline || "",
      careerObjective: user.careerObjective || "",
      institution: user.education?.institution || "",
      degree: user.education?.degree || "",
      fieldOfStudy: user.education?.fieldOfStudy || "",
      graduationYear: user.education?.graduationYear || "",
      gpa: user.education?.gpa || "",
      preferredRolesText: (user.preferredRoles || []).join(", "),
      preferredLocationsText: (user.preferredLocations || []).join(", "),
      profileSkillsText: (user.profileSkills || []).join(", "),
      themePreference: user.themePreference || "light",
    });
  }, [user]);

  const splitList = (str) =>
    str
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        name: form.name.trim(),
        email: form.email.trim(),
        headline: form.headline.trim(),
        careerObjective: form.careerObjective.trim(),
        education: {
          institution: form.institution.trim(),
          degree: form.degree.trim(),
          fieldOfStudy: form.fieldOfStudy.trim(),
          graduationYear: form.graduationYear.trim(),
          gpa: form.gpa.trim(),
        },
        preferredRoles: splitList(form.preferredRolesText),
        preferredLocations: splitList(form.preferredLocationsText),
        profileSkills: splitList(form.profileSkillsText),
        themePreference: form.themePreference,
      };
      const res = await api.put("/profile", payload);
      refreshUser(res.data.data.user);
      setTheme(form.themePreference);
      showToast("Profile and preferences saved");
    } catch (err) {
      showToast(err.message, "error");
    } finally {
      setSaving(false);
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    if (pwdForm.newPassword.length < 6) {
      showToast("New password must be at least 6 characters", "error");
      return;
    }
    if (pwdForm.newPassword !== pwdForm.confirmPassword) {
      showToast("New passwords do not match", "error");
      return;
    }
    setSavingPwd(true);
    try {
      await api.patch("/profile/password", {
        currentPassword: pwdForm.currentPassword,
        newPassword: pwdForm.newPassword,
      });
      setPwdForm({ currentPassword: "", newPassword: "", confirmPassword: "" });
      showToast("Password updated");
    } catch (err) {
      showToast(err.message, "error");
    } finally {
      setSavingPwd(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100">
          Profile &amp; Settings
        </h2>
        <p className="text-xs text-zinc-500 dark:text-zinc-400">
          Manage your candidate profile, target roles, education, and appearance preferences.
        </p>
      </div>

      <form onSubmit={handleSaveProfile} className="space-y-6">
        <Card>
          <CardHeader title="Personal &amp; Career Details" />
          <CardBody className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <InputField
                id="prof-name"
                label="Full Name"
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />
              <InputField
                id="prof-email"
                label="Email Address"
                type="email"
                required
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
              />
            </div>

            <InputField
              id="prof-headline"
              label="Headline"
              value={form.headline}
              onChange={(e) => setForm({ ...form, headline: e.target.value })}
              placeholder="e.g. Final-year CS Student • Backend & Full-Stack"
            />

            <TextareaField
              id="prof-obj"
              label="Career Objective"
              rows={3}
              value={form.careerObjective}
              onChange={(e) =>
                setForm({ ...form, careerObjective: e.target.value })
              }
              placeholder="Summarize your target roles and strengths..."
            />
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Education" />
          <CardBody className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <InputField
                id="prof-inst"
                label="Institution / University"
                value={form.institution}
                onChange={(e) =>
                  setForm({ ...form, institution: e.target.value })
                }
              />
              <InputField
                id="prof-degree"
                label="Degree"
                value={form.degree}
                onChange={(e) => setForm({ ...form, degree: e.target.value })}
                placeholder="e.g. B.Tech, B.S."
              />
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <InputField
                id="prof-field"
                label="Field of Study"
                value={form.fieldOfStudy}
                onChange={(e) =>
                  setForm({ ...form, fieldOfStudy: e.target.value })
                }
                placeholder="Computer Science"
              />
              <InputField
                id="prof-grad"
                label="Graduation Year"
                value={form.graduationYear}
                onChange={(e) =>
                  setForm({ ...form, graduationYear: e.target.value })
                }
                placeholder="2027"
              />
              <InputField
                id="prof-gpa"
                label="GPA / Percentage"
                value={form.gpa}
                onChange={(e) => setForm({ ...form, gpa: e.target.value })}
                placeholder="8.9 / 10"
              />
            </div>
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Job Preferences &amp; Appearance" />
          <CardBody className="space-y-4">
            <InputField
              id="prof-roles"
              label="Preferred Job Roles (comma-separated)"
              value={form.preferredRolesText}
              onChange={(e) =>
                setForm({ ...form, preferredRolesText: e.target.value })
              }
              placeholder="Software Engineer, Backend Developer, Full-Stack Intern"
            />
            <InputField
              id="prof-locs"
              label="Preferred Locations (comma-separated)"
              value={form.preferredLocationsText}
              onChange={(e) =>
                setForm({ ...form, preferredLocationsText: e.target.value })
              }
              placeholder="Bengaluru, Hyderabad, Remote"
            />
            <InputField
              id="prof-skills"
              label="Core Profile Skills (comma-separated)"
              value={form.profileSkillsText}
              onChange={(e) =>
                setForm({ ...form, profileSkillsText: e.target.value })
              }
              placeholder="JavaScript, React, Node.js, MongoDB"
            />
            <SelectField
              id="prof-theme"
              label="Theme Preference"
              value={form.themePreference}
              onChange={(e) => {
                setForm({ ...form, themePreference: e.target.value });
                setTheme(e.target.value);
              }}
              options={[
                { value: "light", label: "Light" },
                { value: "dark", label: "Dark" },
                { value: "system", label: "System Default" },
              ]}
            />

            <div className="flex justify-end pt-2">
              <Button type="submit" disabled={saving}>
                {saving ? "Saving..." : "Save Profile"}
              </Button>
            </div>
          </CardBody>
        </Card>
      </form>

      <Card>
        <CardHeader
          title="Security"
          description="Update your account password"
        />
        <CardBody>
          <form onSubmit={handleChangePassword} className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <InputField
                id="pwd-current"
                label="Current Password"
                type="password"
                required
                value={pwdForm.currentPassword}
                onChange={(e) =>
                  setPwdForm({ ...pwdForm, currentPassword: e.target.value })
                }
              />
              <InputField
                id="pwd-new"
                label="New Password"
                type="password"
                required
                value={pwdForm.newPassword}
                onChange={(e) =>
                  setPwdForm({ ...pwdForm, newPassword: e.target.value })
                }
              />
              <InputField
                id="pwd-confirm"
                label="Confirm New Password"
                type="password"
                required
                value={pwdForm.confirmPassword}
                onChange={(e) =>
                  setPwdForm({ ...pwdForm, confirmPassword: e.target.value })
                }
              />
            </div>
            <div className="flex justify-end">
              <Button type="submit" variant="secondary" disabled={savingPwd}>
                {savingPwd ? "Updating..." : "Update Password"}
              </Button>
            </div>
          </form>
        </CardBody>
      </Card>
    </div>
  );
}
