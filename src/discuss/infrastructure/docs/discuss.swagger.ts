/**
 * @swagger
 * tags:
 *   - name: Discuss
 *     description: Publicaciones, comentarios y votos del foro
 *
 * /api/discuss/posts:
 *   get:
 *     summary: Listar publicaciones visibles
 *     tags: [Discuss]
 *     security: []
 *     parameters:
 *       - in: query
 *         name: search
 *         schema: { type: string, maxLength: 200 }
 *       - in: query
 *         name: authorId
 *         schema: { type: string, format: uuid }
 *       - in: query
 *         name: problemId
 *         schema: { type: string, format: uuid }
 *       - in: query
 *         name: sort
 *         schema: { type: string, enum: [new, top], default: new }
 *       - in: query
 *         name: page
 *         schema: { type: integer, minimum: 1, maximum: 10000, default: 1 }
 *       - in: query
 *         name: limit
 *         schema: { type: integer, minimum: 1, maximum: 100, default: 20 }
 *     responses:
 *       200:
 *         description: Lista de publicaciones
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean }
 *                 data:
 *                   type: array
 *                   items: { $ref: '#/components/schemas/DiscussPostSummary' }
 *                 pagination: { $ref: '#/components/schemas/DiscussPagination' }
 *       400:
 *         description: Filtros invalidos
 *   post:
 *     summary: Crear una publicacion
 *     description: Maximo cinco solicitudes de creacion por minuto por usuario.
 *     tags: [Discuss]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { $ref: '#/components/schemas/CreateDiscussPostRequest' }
 *     responses:
 *       201:
 *         description: Publicacion creada
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean }
 *                 data: { $ref: '#/components/schemas/DiscussPostResponse' }
 *       400:
 *         description: Datos invalidos
 *       401:
 *         description: No autorizado
 *       404:
 *         description: Problema asociado no encontrado
 *       429:
 *         description: Limite de solicitudes excedido
 *
 * /api/discuss/posts/{id}:
 *   parameters:
 *     - in: path
 *       name: id
 *       required: true
 *       schema: { type: string, format: uuid }
 *   get:
 *     summary: Obtener una publicacion visible
 *     tags: [Discuss]
 *     security: []
 *     responses:
 *       200:
 *         description: Publicacion encontrada
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean }
 *                 data: { $ref: '#/components/schemas/DiscussPostResponse' }
 *       400:
 *         description: Identificador invalido
 *       404:
 *         description: Publicacion no encontrada
 *   patch:
 *     summary: Editar una publicacion propia
 *     tags: [Discuss]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { $ref: '#/components/schemas/UpdateDiscussPostRequest' }
 *     responses:
 *       200:
 *         description: Publicacion actualizada
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean }
 *                 data: { $ref: '#/components/schemas/DiscussPostResponse' }
 *       400:
 *         description: Datos invalidos
 *       401:
 *         description: No autorizado
 *       403:
 *         description: El usuario no es propietario
 *       404:
 *         description: Publicacion no encontrada
 *   delete:
 *     summary: Eliminar una publicacion propia
 *     tags: [Discuss]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       204:
 *         description: Publicacion eliminada
 *       400:
 *         description: Identificador invalido
 *       401:
 *         description: No autorizado
 *       403:
 *         description: El usuario no es propietario
 *       404:
 *         description: Publicacion no encontrada
 *
 * /api/discuss/posts/{id}/comments:
 *   parameters:
 *     - in: path
 *       name: id
 *       required: true
 *       schema: { type: string, format: uuid }
 *   get:
 *     summary: Listar comentarios de una publicacion
 *     tags: [Discuss]
 *     security: []
 *     parameters:
 *       - in: query
 *         name: page
 *         schema: { type: integer, minimum: 1, maximum: 10000, default: 1 }
 *       - in: query
 *         name: limit
 *         schema: { type: integer, minimum: 1, maximum: 100, default: 20 }
 *     responses:
 *       200:
 *         description: Lista de comentarios
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean }
 *                 data:
 *                   type: array
 *                   items: { $ref: '#/components/schemas/DiscussCommentResponse' }
 *                 pagination:
 *                   type: object
 *                   properties:
 *                     page: { type: integer }
 *                     limit: { type: integer }
 *       400:
 *         description: Parametros invalidos
 *       404:
 *         description: Publicacion no encontrada
 *   post:
 *     summary: Crear un comentario
 *     tags: [Discuss]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { $ref: '#/components/schemas/CreateDiscussCommentRequest' }
 *     responses:
 *       201:
 *         description: Comentario creado
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean }
 *                 data: { $ref: '#/components/schemas/DiscussCommentResponse' }
 *       400:
 *         description: Datos invalidos
 *       401:
 *         description: No autorizado
 *       404:
 *         description: Publicacion no encontrada
 *
 * /api/discuss/posts/{id}/vote:
 *   parameters:
 *     - in: path
 *       name: id
 *       required: true
 *       schema: { type: string, format: uuid }
 *   put:
 *     summary: Crear o actualizar un voto
 *     description: Cada usuario tiene un unico voto por publicacion.
 *     tags: [Discuss]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { $ref: '#/components/schemas/DiscussVoteRequest' }
 *     responses:
 *       200:
 *         description: Voto registrado o actualizado
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean }
 *                 data: { $ref: '#/components/schemas/DiscussVoteResponse' }
 *       400:
 *         description: Voto invalido
 *       401:
 *         description: No autorizado
 *       404:
 *         description: Publicacion no encontrada
 *   delete:
 *     summary: Retirar el voto propio
 *     tags: [Discuss]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       204:
 *         description: Voto retirado
 *       400:
 *         description: Identificador invalido
 *       401:
 *         description: No autorizado
 *       404:
 *         description: Publicacion no encontrada
 */

export {};
