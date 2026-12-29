# Normalización de bases de datos

La primera forma normal (1FN) exige que cada columna guarde valores atómicos, sin listas ni grupos repetidos.

La segunda forma normal (2FN) exige estar en 1FN y que ningún atributo dependa solo de una parte de la clave compuesta.

La tercera forma normal (3FN) exige estar en 2FN y que no haya dependencias transitivas: un atributo que no es clave no puede depender de otro atributo que tampoco es clave.

La desnormalización duplica datos a propósito para acelerar las consultas de lectura, a cambio de más trabajo al escribir.
