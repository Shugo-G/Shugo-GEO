from django.contrib.auth import get_user_model
from django.test import TestCase

from apps.core.testing import ROL_CONSULTA, cliente, datos_base


class AccesosPorModuloTests(TestCase):
    def setUp(self):
        datos_base()
        self.admin = cliente()
        self.consulta = cliente(ROL_CONSULTA, "lector")
        self.usuario = get_user_model().objects.get(username="lector")

    def test_ajuste_por_modulo_reemplaza_al_rol(self):
        r = self.admin.patch(
            f"/api/auth/usuarios/{self.usuario.pk}/",
            {"accesos": {"servicios": "escritura", "patrimonio": "ninguno"}},
            format="json",
        )
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(r.data["accesos"], {"servicios": "escritura", "patrimonio": "ninguno"})
        usuario = get_user_model().objects.get(pk=self.usuario.pk)
        self.assertTrue(usuario.has_perm("servicios.add_lineamovil"))
        self.assertFalse(usuario.has_perm("patrimonio.view_cargopatrimonial"))
        self.assertTrue(usuario.has_perm("personal.view_empleado"))  # el resto, según el rol
        self.assertFalse(usuario.has_perm("personal.add_empleado"))
        # Quitar el ajuste vuelve a lo del rol
        self.admin.patch(f"/api/auth/usuarios/{self.usuario.pk}/", {"accesos": {}}, format="json")
        usuario = get_user_model().objects.get(pk=self.usuario.pk)
        self.assertTrue(usuario.has_perm("patrimonio.view_cargopatrimonial"))
        self.assertFalse(usuario.has_perm("servicios.add_lineamovil"))

    def test_solo_el_administrador_edita_usuarios(self):
        r = self.consulta.patch(f"/api/auth/usuarios/{self.usuario.pk}/", {"accesos": {"servicios": "escritura"}}, format="json")
        self.assertEqual(r.status_code, 403)
        self.assertEqual(self.admin.get("/api/auth/usuarios/modulos/").status_code, 200)


class IngresoLdapTests(TestCase):
    def setUp(self):
        datos_base()
        self.admin = cliente()

    def login(self, usuario, password):
        from rest_framework.test import APIClient

        return APIClient().post("/api/auth/token/", {"username": usuario, "password": password}, format="json")

    def test_usuario_inexistente_no_autorizado_sin_consultar_ldap(self):
        from unittest import mock

        with mock.patch("apps.accounts.ldap.validar_credenciales") as validar:
            r = self.login("nadie", "x")
        self.assertEqual(r.status_code, 401)
        self.assertIn("No autorizado", r.data["detail"])
        validar.assert_not_called()

    def test_alta_con_ldap_y_login(self):
        from unittest import mock

        r = self.admin.post(
            "/api/auth/usuarios/",
            {"username": "jperez", "first_name": "Juan", "ingreso_ldap": True, "roles": []},
            format="json",
        )
        self.assertEqual(r.status_code, 201, r.data)
        usuario = get_user_model().objects.get(username="jperez")
        self.assertFalse(usuario.has_usable_password())
        with mock.patch("apps.accounts.ldap.validar_credenciales", return_value=True) as validar:
            r = self.login("jperez", "clave-ldap")
        self.assertEqual(r.status_code, 200, r.data)
        validar.assert_called_once_with("jperez", "clave-ldap")
        with mock.patch("apps.accounts.ldap.validar_credenciales", return_value=False):
            self.assertEqual(self.login("jperez", "mala").status_code, 401)
        from apps.accounts.ldap import ErrorLdap

        with mock.patch("apps.accounts.ldap.validar_credenciales", side_effect=ErrorLdap("caído")):
            r = self.login("jperez", "clave-ldap")
        self.assertEqual(r.status_code, 401)
        self.assertIn("LDAP", r.data["detail"])

    def test_usuario_local_sigue_con_su_contrasena(self):
        get_user_model().objects.create_user(username="local", password="clave-local-1")
        self.assertEqual(self.login("local", "clave-local-1").status_code, 200)
        self.assertEqual(self.login("local", "otra").status_code, 401)
