# Apuntes de otras unidades

El modelo entidad relación describe las entidades, sus atributos y las relaciones entre ellas. La cardinalidad indica cuántas ocurrencias de una entidad se asocian con otra.

Un índice B-tree acelera las búsquedas por igualdad y por rango. Cada índice ocupa espacio y hace más lentas las inserciones, por lo que no conviene crear uno por cada columna.

Una transacción cumple las propiedades ACID: atomicidad, consistencia, aislamiento y durabilidad. Si algo falla a mitad de camino, se deshacen todos los cambios con ROLLBACK.

El nivel de aislamiento serializable evita lecturas fantasma, pero reduce la concurrencia. Read committed es el nivel por defecto en muchos motores.

Un interbloqueo ocurre cuando dos transacciones esperan cada una por un recurso que tiene la otra. El motor cancela una de ellas para que la otra pueda seguir.

La cláusula GROUP BY agrupa filas con el mismo valor y permite usar funciones como COUNT, SUM y AVG. HAVING filtra los grupos ya formados, mientras que WHERE filtra filas antes de agrupar.

Una vista es una consulta guardada con nombre. No almacena datos, salvo que sea materializada, y entonces hay que refrescarla para que muestre los cambios recientes.

La replicación copia los datos a otros servidores para repartir las lecturas y resistir caídas. Con replicación asíncrona, una réplica puede ir unos segundos por detrás.

El monitor del laboratorio, Andrés Rincón, atiende los martes a las diez de la mañana. El primer taller se entrega el 2 de febrero y vale el 15 por ciento.

El segundo taller se hace en parejas y trata sobre consultas con JOIN. Se necesitan 20 puntos para que cuente como participación.
