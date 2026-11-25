import React, { useState, useEffect } from "react";
import { Form, Button, Container, Alert } from "react-bootstrap";

const ActualizarPorTropa = () => {
  const [tropas, setTropas] = useState([]);
  const [categoriaSeleccionada, setCategoriaSeleccionada] = useState("");
  const [tropaSeleccionada, setTropaSeleccionada] = useState("");

  const [categoria, setCategoria] = useState("");
  const [subcategoria, setSubcategoria] = useState("");
  const [costo, setCosto] = useState("");

  // NUEVO: Fecha de faena
  const [fechaFaena, setFechaFaena] = useState("");

  const [mensaje, setMensaje] = useState("");
  const [exito, setExito] = useState(false);

  const apiUrl = process.env.REACT_APP_API_URL;

  // Obtener tropas según categoría
  useEffect(() => {
    const fetchTropasPorCategoria = async () => {
      if (!categoriaSeleccionada) {
        setTropas([]);
        return;
      }

      try {
        const res = await fetch(
          `${apiUrl}/productos/tropas?categoria=${encodeURIComponent(
            categoriaSeleccionada
          )}`,
          {
            credentials: "include",
          }
        );

        const data = await res.json();

        if (Array.isArray(data.tropas)) {
          const unicas = Array.from(
            new Set(data.tropas.map(String))
          );

          setTropas(unicas);
        } else {
          setTropas([]);
        }
      } catch (err) {
        console.error("Error al obtener tropas:", err);
        setTropas([]);
      }
    };

    // Limpiar campos al cambiar categoría
    setTropaSeleccionada("");
    setSubcategoria("");
    setCosto("");
    setFechaFaena("");
    setMensaje("");
    setExito(false);

    setCategoria(categoriaSeleccionada);

    fetchTropasPorCategoria();
  }, [categoriaSeleccionada, apiUrl]);

  // Limpiar formulario después de actualizar
  const limpiarFormulario = () => {
    setCategoriaSeleccionada("");
    setTropaSeleccionada("");
    setCategoria("");
    setSubcategoria("");
    setCosto("");
    setFechaFaena("");
  };

  // Actualizar masivamente
  const handleActualizar = async () => {
    if (!categoriaSeleccionada) {
      setExito(false);
      setMensaje("Debe seleccionar una categoría.");
      return;
    }

    if (!tropaSeleccionada) {
      setExito(false);
      setMensaje("Debe seleccionar una tropa.");
      return;
    }

    try {
      const datosActualizar = {
        tropa: tropaSeleccionada,
        categoria_producto: categoria,
        subcategoria: subcategoria,
        costo: costo,
      };

      // NUEVO: Enviar fecha de faena solamente si fue informada
      if (fechaFaena) {
        datosActualizar.fecha_faena = fechaFaena;
      }

      const response = await fetch(
        `${apiUrl}/productos/actualizar-por-tropa`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          credentials: "include",
          body: JSON.stringify(datosActualizar),
        }
      );

      const data = await response.json();

      setExito(response.ok);
      setMensaje(data.mensaje || "Actualización completada.");

      if (response.ok) {
        limpiarFormulario();
      }
    } catch (error) {
      console.error(error);
      setExito(false);
      setMensaje("Error al actualizar productos.");
    }
  };

  // Helper para limpiar mensajes al editar
  const handleFieldChange = (setter) => (e) => {
    setter(e.target.value);
    setMensaje("");
    setExito(false);
  };

  // Deshabilitar tropa hasta seleccionar categoría
  const tropaDisabled = !categoriaSeleccionada;

  // Deshabilitar campos hasta seleccionar categoría y tropa
  const camposDisabled =
    !tropaSeleccionada || !categoriaSeleccionada;

  return (
    <Container className="mt-4">
      <h4 className="my-list-title dark-text mb-4 text-center">
        Actualizar productos por Tropa
      </h4>

      {mensaje && (
        <Alert
          variant={exito ? "success" : "danger"}
          className="text-center"
        >
          {mensaje}
        </Alert>
      )}

      <div style={{ maxWidth: "400px", margin: "auto" }}>
        <Form>

          {/* 1. Categoría */}
          <Form.Group className="mb-3">
            <Form.Label>Categoría</Form.Label>

            <Form.Select
              value={categoriaSeleccionada}
              onChange={(e) => {
                setCategoriaSeleccionada(e.target.value);
              }}
              className="my-input custom-style-select"
              size="lg"
            >
              <option value="">
                Seleccione una categoría
              </option>

              <option value="bovino">bovino</option>
              <option value="porcino">porcino</option>
            </Form.Select>
          </Form.Group>

          {/* 2. Tropa */}
          <Form.Group className="mb-3">
            <Form.Label>Tropa</Form.Label>

            <Form.Select
              value={tropaSeleccionada}
              onChange={(e) => {
                setTropaSeleccionada(e.target.value);
                setMensaje("");
                setExito(false);
              }}
              className="my-input custom-style-select"
              size="lg"
              disabled={tropaDisabled}
            >
              <option value="">
                {tropaDisabled
                  ? "Seleccione primero una categoría"
                  : "Seleccione una tropa"}
              </option>

              {tropas.map((tropa) => (
                <option key={tropa} value={tropa}>
                  {tropa}
                </option>
              ))}
            </Form.Select>
          </Form.Group>

          {/* 3. Subcategoría */}
          <Form.Group className="mb-3">
            <Form.Label>Subcategoría</Form.Label>

            <Form.Select
              value={subcategoria}
              onChange={handleFieldChange(setSubcategoria)}
              className="my-input custom-style-select"
              size="lg"
              disabled={camposDisabled}
            >
              <option value="">
                Seleccione una subcategoría
              </option>

              <option value="nt">nt</option>
              <option value="va">va</option>
              <option value="cerdo">cerdo</option>
            </Form.Select>
          </Form.Group>

          {/* 4. Costo */}
          <Form.Group className="mb-3">
            <Form.Label>Costo</Form.Label>

            <Form.Control
              type="text"
              inputMode="decimal"
              value={costo}
              onChange={(e) => {
                const input = e.target.value.replace(",", ".");

                if (/^\d*(\.\d{0,2})?$/.test(input)) {
                  setCosto(input);
                  setMensaje("");
                  setExito(false);
                }
              }}
              className="my-input custom-style-select"
              size="lg"
              placeholder="Ej: 123.45"
              disabled={camposDisabled}
            />
          </Form.Group>

          {/* 5. NUEVO: Fecha de faena */}
          <Form.Group className="mb-3">
            <Form.Label>
              Fecha de faena
            </Form.Label>

            <Form.Control
              type="date"
              value={fechaFaena}
              onChange={handleFieldChange(setFechaFaena)}
              className="my-input custom-style-select"
              size="lg"
              disabled={camposDisabled}
            />

            <Form.Text className="text-muted">
              Si deja este campo vacío, se conservará
              la fecha de faena existente.
            </Form.Text>
          </Form.Group>

          {/* 6. Botón actualizar */}
          <div className="text-center">
            <Button
              variant="primary"
              onClick={handleActualizar}
              disabled={
                !categoriaSeleccionada || !tropaSeleccionada
              }
            >
              Actualizar Productos
            </Button>
          </div>

        </Form>
      </div>
    </Container>
  );
};

export default ActualizarPorTropa;
