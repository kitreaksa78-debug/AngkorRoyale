extends Node3D

# Angkor Royale - Godot 4.3 High-3D Battle Royale
# Loads all 11 real .glb 3D models from res://assets/models/ with ACES, Bloom, Fog & Soft Shadows.

const MODELS_DIR := "res://assets/models/"

const WEAPONS := [
	{"name": "AK-Angkor AR", "file": "weapon_rifle.glb", "damage": 28.0, "hs": 2.3, "rate": 0.12, "mag": 30, "res": 150, "spread": 0.025, "ads_fov": 42.0, "pellets": 1, "recoil": 0.018},
	{"name": "MP-Tonle SMG", "file": "weapon_smg.glb", "damage": 19.0, "hs": 2.0, "rate": 0.075, "mag": 35, "res": 175, "spread": 0.04, "ads_fov": 46.0, "pellets": 1, "recoil": 0.011},
	{"name": "M1014 Shotgun", "file": "weapon_shotgun.glb", "damage": 15.0, "hs": 1.8, "rate": 0.68, "mag": 6, "res": 30, "spread": 0.095, "ads_fov": 50.0, "pellets": 7, "recoil": 0.055},
	{"name": "AWM Sniper", "file": "weapon_sniper.glb", "damage": 95.0, "hs": 2.6, "rate": 1.15, "mag": 5, "res": 25, "spread": 0.005, "ads_fov": 22.0, "pellets": 1, "recoil": 0.068},
	{"name": "Desert Pistol", "file": "weapon_pistol.glb", "damage": 22.0, "hs": 2.1, "rate": 0.22, "mag": 12, "res": 60, "spread": 0.03, "ads_fov": 48.0, "pellets": 1, "recoil": 0.024},
]

const HOUSE_MODELS := ["house_bamboo.glb", "house_malay.glb", "house_nipa.glb", "house_thai.glb"]
const BOT_MODELS := ["char_soldier.glb", "char_girl.glb"]

# Match state
var match_active := true
var alive_count: int = 21
var kills := 0
var hp := 100.0
var armor := 60.0
var medkits := 2

# Weapon state
var weapon_idx := 0
var ammo: Array[int] = [30, 35, 6, 5, 12]
var reserve: Array[int] = [150, 175, 30, 25, 60]
var fire_cd := 0.0
var reload_timer := 0.0
var is_ads := false
var is_firing := false
var is_crouching := false

# Player / Camera
var player: CharacterBody3D
var player_weapon_holder: Node3D
var cam_pivot: Node3D
var cam: Camera3D
var yaw := 0.0
var pitch := -0.14
var recoil_pitch := 0.0
var touch_move := Vector2.ZERO
var joy_touch_id := -1
var look_touch_id := -1
var joy_center := Vector2.ZERO
var joy_radius := 85.0

# World / Zone / Bots
var bots: Array[Dictionary] = []
var zone_mesh: MeshInstance3D
var zone_radius: float = 220.0
var zone_delay: float = 24.0
var zone_elapsed := 0.0
var zone_dmg_timer := 0.0
var rng := RandomNumberGenerator.new()

# HUD refs
var alive_label: Label
var kills_label: Label
var zone_label: Label
var weapon_label: Label
var hp_bar: ColorRect
var armor_bar: ColorRect
var med_btn: Button
var hit_marker: ColorRect
var hit_timer := 0.0
var joy_knob: Control
var end_panel: Control
var end_title: Label
var tracer_mesh: MeshInstance3D
var tracer_timer := 0.0


func _ready() -> void:
	rng.randomize()
	_setup_environment()
	_build_arena()
	_setup_zone()
	_spawn_player()
	_spawn_bots(20)
	_build_hud()
	_update_hud()


func _setup_environment() -> void:
	var we := WorldEnvironment.new()
	var env := Environment.new()
	env.background_mode = Environment.BG_SKY
	var sky := Sky.new()
	var sky_mat := ProceduralSkyMaterial.new()
	sky_mat.sky_top_color = Color(0.14, 0.36, 0.78)
	sky_mat.sky_horizon_color = Color(0.86, 0.66, 0.42)
	sky_mat.ground_horizon_color = Color(0.76, 0.64, 0.46)
	sky_mat.ground_bottom_color = Color(0.28, 0.24, 0.16)
	sky_mat.sun_angle_max = 18.0
	sky.sky_material = sky_mat
	env.sky = sky

	# Cinematic High-3D settings: ACES Tonemapping, Glow/Bloom, Fog
	env.tonemap_mode = Environment.TONE_MAPPER_ACES
	env.tonemap_exposure = 0.90
	env.glow_enabled = true
	env.glow_intensity = 0.24
	env.glow_bloom = 0.06
	env.fog_enabled = true
	env.fog_light_color = Color(0.92, 0.82, 0.66)
	env.fog_density = 0.0022
	env.ambient_light_source = Environment.AMBIENT_SOURCE_SKY
	env.ambient_light_energy = 0.55
	we.environment = env
	add_child(we)

	# Golden-Hour Directional Sun with Soft Shadows
	var sun := DirectionalLight3D.new()
	sun.light_color = Color(1.0, 0.86, 0.64)
	sun.light_energy = 1.75
	sun.shadow_enabled = true
	sun.shadow_bias = 0.08
	sun.shadow_normal_bias = 2.2
	sun.directional_shadow_max_distance = 180.0
	sun.rotation_degrees = Vector3(-28.0, 52.0, 0.0)
	add_child(sun)


func _load_glb(file_name: String) -> Node3D:
	var path := MODELS_DIR + file_name
	if ResourceLoader.exists(path):
		var res = load(path)
		if res is PackedScene:
			return res.instantiate()
	return null


func _make_pbr_mat(col: Color, rough: float = 0.78, metal: float = 0.05) -> StandardMaterial3D:
	var m := StandardMaterial3D.new()
	m.albedo_color = col
	m.roughness = rough
	m.metallic = metal
	return m


func _normalize_height(node: Node3D, target_h: float, ground_it: bool = true) -> void:
	var min_y := 1e9
	var max_y := -1e9
	var found := false
	for child in _get_all_meshes(node):
		var aabb: AABB = child.get_aabb()
		var t: Transform3D = node.transform.affine_inverse() * child.transform
		var corners: Array[Vector3] = [
			t * aabb.position,
			t * (aabb.position + Vector3(aabb.size.x, 0, 0)),
			t * (aabb.position + Vector3(0, aabb.size.y, 0)),
			t * (aabb.position + Vector3(0, 0, aabb.size.z)),
			t * (aabb.position + aabb.size),
		]
		for c in corners:
			min_y = minf(min_y, c.y)
			max_y = maxf(max_y, c.y)
			found = true
	if found and (max_y - min_y) > 0.01:
		var s: float = target_h / (max_y - min_y)
		node.scale *= s
		if ground_it:
			node.position.y -= min_y * s


func _normalize_max_dim(node: Node3D, target_len: float) -> void:
	var min_v := Vector3(1e9, 1e9, 1e9)
	var max_v := Vector3(-1e9, -1e9, -1e9)
	var found := false
	for child in _get_all_meshes(node):
		var aabb: AABB = child.get_aabb()
		var t: Transform3D = node.transform.affine_inverse() * child.transform
		var corners: Array[Vector3] = [
			t * aabb.position,
			t * (aabb.position + Vector3(aabb.size.x, 0, 0)),
			t * (aabb.position + Vector3(0, aabb.size.y, 0)),
			t * (aabb.position + Vector3(0, 0, aabb.size.z)),
			t * (aabb.position + aabb.size),
		]
		for c in corners:
			min_v.x = minf(min_v.x, c.x)
			min_v.y = minf(min_v.y, c.y)
			min_v.z = minf(min_v.z, c.z)
			max_v.x = maxf(max_v.x, c.x)
			max_v.y = maxf(max_v.y, c.y)
			max_v.z = maxf(max_v.z, c.z)
			found = true
	if found:
		var sz: Vector3 = max_v - min_v
		var biggest: float = maxf(sz.x, maxf(sz.y, sz.z))
		if biggest > 0.001:
			var s: float = target_len / biggest
			node.scale = Vector3.ONE * s
			var center: Vector3 = (min_v + max_v) * 0.5
			node.position = -center * s
			# Rotate barrel forward (-Z) if model is built along X axis
			if sz.x > sz.z:
				node.rotation.y = PI * 0.5


func _get_all_meshes(node: Node) -> Array[MeshInstance3D]:
	var arr: Array[MeshInstance3D] = []
	if node is MeshInstance3D:
		arr.append(node)
	for c in node.get_children():
		arr.append_array(_get_all_meshes(c))
	return arr


func _build_arena() -> void:
	# 1. Massive 600m x 600m Island Ground + Collision
	var ground_body := StaticBody3D.new()
	var g_mesh := MeshInstance3D.new()
	var plane := PlaneMesh.new()
	plane.size = Vector2(600.0, 600.0)
	g_mesh.mesh = plane
	g_mesh.material_override = _make_pbr_mat(Color(0.31, 0.42, 0.21), 0.92, 0.0)
	ground_body.add_child(g_mesh)
	var g_col := CollisionShape3D.new()
	var g_shape := WorldBoundaryShape3D.new()
	g_col.shape = g_shape
	ground_body.add_child(g_col)
	add_child(ground_body)

	# 2. Outer Turquoise Water / Moat surrounding the island
	var water_mesh := MeshInstance3D.new()
	var w_plane := PlaneMesh.new()
	w_plane.size = Vector2(1400.0, 1400.0)
	water_mesh.mesh = w_plane
	water_mesh.position = Vector3(0.0, -1.2, 0.0)
	var w_mat := _make_pbr_mat(Color(0.14, 0.46, 0.56), 0.14, 0.28)
	water_mesh.material_override = w_mat
	add_child(water_mesh)

	# 3. Dirt & Sandstone Crossroads across the 600m map
	var road_mat := _make_pbr_mat(Color(0.64, 0.52, 0.36), 0.94, 0.0)
	var road_ns := MeshInstance3D.new()
	var r_ns_mesh := PlaneMesh.new()
	r_ns_mesh.size = Vector2(10.0, 480.0)
	road_ns.mesh = r_ns_mesh
	road_ns.position = Vector3(0.0, 0.03, 0.0)
	road_ns.material_override = road_mat
	add_child(road_ns)

	var road_ew := MeshInstance3D.new()
	var r_ew_mesh := PlaneMesh.new()
	r_ew_mesh.size = Vector2(480.0, 10.0)
	road_ew.mesh = r_ew_mesh
	road_ew.position = Vector3(0.0, 0.035, 0.0)
	road_ew.material_override = road_mat
	add_child(road_ew)

	# 4. Grand Multi-Tier Angkor Sandstone Temple Compound at Center
	var sandstone := _make_pbr_mat(Color(0.60, 0.51, 0.38), 0.86, 0.04)
	var dark_stone := _make_pbr_mat(Color(0.45, 0.38, 0.29), 0.90, 0.05)
	_add_box_obstacle(Vector3(0.0, 1.5, 10.0), Vector3(28.0, 3.0, 28.0), dark_stone)
	_add_box_obstacle(Vector3(0.0, 4.8, 10.0), Vector3(16.0, 4.0, 16.0), sandstone)
	_add_box_obstacle(Vector3(0.0, 10.0, 10.0), Vector3(7.0, 8.0, 7.0), sandstone)
	_add_box_obstacle(Vector3(0.0, 15.5, 10.0), Vector3(3.2, 4.0, 3.2), dark_stone)
	# 4 Corner Angkor Towers
	var corner_offsets: Array[Vector3] = [
		Vector3(-11.0, 6.0, -1.0), Vector3(11.0, 6.0, -1.0),
		Vector3(-11.0, 6.0, 21.0), Vector3(11.0, 6.0, 21.0),
	]
	for off: Vector3 in corner_offsets:
		_add_box_obstacle(off, Vector3(4.5, 6.5, 4.5), sandstone)
		_add_box_obstacle(off + Vector3(0.0, 4.4, 0.0), Vector3(2.4, 2.8, 2.4), dark_stone)

	# 5. Four Khmer/SEA Village Clusters (20 real .glb houses total!)
	var villages: Array[Vector3] = [
		Vector3(78.0, 0.0, 65.0),
		Vector3(-82.0, 0.0, 72.0),
		Vector3(90.0, 0.0, -85.0),
		Vector3(-88.0, 0.0, -78.0),
	]
	var house_idx: int = 0
	for v_center: Vector3 in villages:
		for j in range(5):
			var a: float = (float(j) / 5.0) * TAU + rng.randf_range(-0.2, 0.2)
			var r: float = 16.0 if j < 4 else 32.0
			var pos: Vector3 = v_center + Vector3(cos(a) * r, 0.0, sin(a) * r)
			var h_file: String = HOUSE_MODELS[house_idx % HOUSE_MODELS.size()]
			house_idx += 1
			var house: Node3D = _load_glb(h_file)
			if house != null:
				var holder := StaticBody3D.new()
				holder.position = pos
				holder.rotation.y = -a + PI * 0.5
				add_child(holder)
				holder.add_child(house)
				_normalize_height(house, 6.4, true)
				var col := CollisionShape3D.new()
				var box := BoxShape3D.new()
				box.size = Vector3(6.2, 5.2, 6.2)
				col.shape = box
				col.position = Vector3(0.0, 2.6, 0.0)
				holder.add_child(col)
			else:
				_add_box_obstacle(pos + Vector3(0.0, 1.5, 0.0), Vector3(6.0, 3.0, 2.5), sandstone)

	# 6. High-FPS Forest & Rocks via MultiMeshInstance3D (only 3 draw calls!)
	_build_multimesh_foliage(dark_stone)

	# Bullet tracer line
	tracer_mesh = MeshInstance3D.new()
	var t_mat := StandardMaterial3D.new()
	t_mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	t_mat.albedo_color = Color(1.0, 0.88, 0.42)
	tracer_mesh.material_override = t_mat
	tracer_mesh.visible = false
	add_child(tracer_mesh)


func _build_multimesh_foliage(rock_mat: Material) -> void:
	var tree_count: int = 240
	var rock_count: int = 85

	# Tree Trunks MultiMesh
	var trunk_mm := MultiMesh.new()
	trunk_mm.transform_format = MultiMesh.TRANSFORM_3D
	trunk_mm.instance_count = tree_count
	var trunk_cyl := CylinderMesh.new()
	trunk_cyl.top_radius = 0.24
	trunk_cyl.bottom_radius = 0.36
	trunk_cyl.height = 7.0
	trunk_cyl.radial_segments = 7
	trunk_mm.mesh = trunk_cyl

	# Tree Canopy MultiMesh
	var leaf_mm := MultiMesh.new()
	leaf_mm.transform_format = MultiMesh.TRANSFORM_3D
	leaf_mm.instance_count = tree_count
	var leaf_sphere := SphereMesh.new()
	leaf_sphere.radius = 2.8
	leaf_sphere.height = 3.2
	leaf_sphere.radial_segments = 9
	leaf_sphere.rings = 6
	leaf_mm.mesh = leaf_sphere

	var placed: int = 0
	var tries: int = 0
	while placed < tree_count and tries < 900:
		tries += 1
		var tx: float = rng.randf_range(-245.0, 245.0)
		var tz: float = rng.randf_range(-245.0, 245.0)
		# Keep roads & central temple clear
		if absf(tx) < 12.0 or absf(tz) < 12.0:
			continue
		if Vector2(tx, tz - 10.0).length() < 30.0:
			continue
		var s: float = rng.randf_range(0.75, 1.55)
		var tr_t := Transform3D(Basis.IDENTITY.scaled(Vector3(s, s, s)), Vector3(tx, 3.5 * s, tz))
		trunk_mm.set_instance_transform(placed, tr_t)
		var lf_t := Transform3D(Basis.IDENTITY.scaled(Vector3(s * 1.15, s * 0.85, s * 1.15)), Vector3(tx, 7.6 * s, tz))
		leaf_mm.set_instance_transform(placed, lf_t)
		placed += 1
	trunk_mm.visible_instance_count = placed
	leaf_mm.visible_instance_count = placed

	var trunk_mi := MultiMeshInstance3D.new()
	trunk_mi.multimesh = trunk_mm
	trunk_mi.material_override = _make_pbr_mat(Color(0.36, 0.25, 0.15), 0.92, 0.0)
	add_child(trunk_mi)

	var leaf_mi := MultiMeshInstance3D.new()
	leaf_mi.multimesh = leaf_mm
	leaf_mi.material_override = _make_pbr_mat(Color(0.20, 0.42, 0.16), 0.86, 0.0)
	add_child(leaf_mi)

	# Sandstone Cover Boulders MultiMesh
	var rock_mm := MultiMesh.new()
	rock_mm.transform_format = MultiMesh.TRANSFORM_3D
	rock_mm.instance_count = rock_count
	var rock_box := BoxMesh.new()
	rock_box.size = Vector3(2.8, 1.9, 2.4)
	rock_mm.mesh = rock_box
	for k in range(rock_count):
		var rx: float = rng.randf_range(-215.0, 215.0)
		var rz: float = rng.randf_range(-215.0, 215.0)
		if Vector2(rx, rz - 10.0).length() < 26.0:
			rx += 34.0
		var rs: float = rng.randf_range(0.65, 1.9)
		var rot := Basis(Vector3.UP, rng.randf_range(0.0, TAU)).scaled(Vector3(rs, rs * 0.85, rs))
		rock_mm.set_instance_transform(k, Transform3D(rot, Vector3(rx, 0.65 * rs, rz)))

	var rock_mi := MultiMeshInstance3D.new()
	rock_mi.multimesh = rock_mm
	rock_mi.material_override = rock_mat
	add_child(rock_mi)


func _add_box_obstacle(pos: Vector3, sz: Vector3, mat: Material) -> void:
	var body := StaticBody3D.new()
	body.position = pos
	var mi := MeshInstance3D.new()
	var bm := BoxMesh.new()
	bm.size = sz
	mi.mesh = bm
	mi.material_override = mat
	body.add_child(mi)
	var col := CollisionShape3D.new()
	var bs := BoxShape3D.new()
	bs.size = sz
	col.shape = bs
	body.add_child(col)
	add_child(body)


func _setup_zone() -> void:
	zone_mesh = MeshInstance3D.new()
	var cyl := CylinderMesh.new()
	cyl.top_radius = 1.0
	cyl.bottom_radius = 1.0
	cyl.height = 60.0
	cyl.radial_segments = 48
	zone_mesh.mesh = cyl
	var mat := StandardMaterial3D.new()
	mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	mat.albedo_color = Color(0.15, 0.58, 1.0, 0.22)
	mat.cull_mode = BaseMaterial3D.CULL_DISABLED
	zone_mesh.material_override = mat
	zone_mesh.position = Vector3(0, 30, 0)
	zone_mesh.scale = Vector3(zone_radius, 1, zone_radius)
	add_child(zone_mesh)


func _spawn_player() -> void:
	player = CharacterBody3D.new()
	player.position = Vector3(0, 0.1, -30)
	add_child(player)

	var col := CollisionShape3D.new()
	var cap := CapsuleShape3D.new()
	cap.radius = 0.38
	cap.height = 1.8
	col.shape = cap
	col.position = Vector3(0, 0.9, 0)
	player.add_child(col)

	var model := _load_glb("char_soldier.glb")
	if model != null:
		player.add_child(model)
		_normalize_height(model, 1.8, true)
		model.rotation.y = PI
	else:
		var fb := MeshInstance3D.new()
		var cm := CapsuleMesh.new()
		cm.radius = 0.36
		cm.height = 1.75
		fb.mesh = cm
		fb.position = Vector3(0, 0.9, 0)
		fb.material_override = _make_pbr_mat(Color(0.2, 0.5, 0.9), 0.5, 0.1)
		player.add_child(fb)

	player_weapon_holder = Node3D.new()
	player_weapon_holder.position = Vector3(0.30, 1.18, -0.44)
	player.add_child(player_weapon_holder)
	_refresh_player_weapon_mesh()

	cam_pivot = Node3D.new()
	cam_pivot.position = Vector3(0.58, 1.62, 0)
	player.add_child(cam_pivot)

	cam = Camera3D.new()
	cam.fov = 64.0
	cam.far = 850.0
	cam.position = Vector3(0, 0.28, 3.6)
	cam_pivot.add_child(cam)
	cam.current = true


func _refresh_player_weapon_mesh() -> void:
	for c in player_weapon_holder.get_children():
		c.queue_free()
	var w_file: String = WEAPONS[weapon_idx]["file"]
	var gun := _load_glb(w_file)
	if gun != null:
		player_weapon_holder.add_child(gun)
		var g_len: float = 0.34 if w_file == "weapon_pistol.glb" else (1.05 if w_file == "weapon_sniper.glb" else 0.78)
		_normalize_max_dim(gun, g_len)
	else:
		var fb := MeshInstance3D.new()
		var bm := BoxMesh.new()
		bm.size = Vector3(0.1, 0.14, 0.65)
		fb.mesh = bm
		fb.material_override = _make_pbr_mat(Color(0.15, 0.16, 0.18), 0.35, 0.85)
		player_weapon_holder.add_child(fb)


func _spawn_bots(count: int) -> void:
	for i in range(count):
		var angle := (float(i) / float(count)) * TAU
		var dist := rng.randf_range(35.0, 185.0)
		var bot := CharacterBody3D.new()
		bot.name = "Bot_%d" % (i + 1)
		bot.position = Vector3(cos(angle) * dist, 0.1, sin(angle) * dist)
		add_child(bot)

		var col := CollisionShape3D.new()
		var cap := CapsuleShape3D.new()
		cap.radius = 0.42
		cap.height = 1.75
		col.shape = cap
		col.position = Vector3(0, 0.88, 0)
		bot.add_child(col)

		var model := _load_glb(BOT_MODELS[i % BOT_MODELS.size()])
		if model != null:
			bot.add_child(model)
			_normalize_height(model, 1.8, true)
			model.rotation.y = PI
		else:
			var fb := MeshInstance3D.new()
			var cm := CapsuleMesh.new()
			cm.radius = 0.36
			cm.height = 1.75
			fb.mesh = cm
			fb.position = Vector3(0, 0.9, 0)
			fb.material_override = _make_pbr_mat(Color(0.86, 0.25, 0.2), 0.55, 0.05)
			bot.add_child(fb)

		bots.append({
			"node": bot,
			"hp": 85.0,
			"alive": true,
			"wander": Vector3(rng.randf_range(-50, 50), 0, rng.randf_range(-50, 50)),
			"wander_t": rng.randf_range(2.0, 6.0),
			"fire_t": rng.randf_range(0.8, 2.0),
			"strafe": 1.0 if rng.randf() > 0.5 else -1.0,
		})


func _physics_process(delta: float) -> void:
	if not match_active:
		return

	_update_player(delta)
	_update_weapons(delta)
	_update_bots(delta)
	_update_zone(delta)

	if hit_timer > 0.0:
		hit_timer -= delta
		if hit_timer <= 0.0 and hit_marker:
			hit_marker.visible = false
	if tracer_timer > 0.0:
		tracer_timer -= delta
		if tracer_timer <= 0.0 and tracer_mesh:
			tracer_mesh.visible = false


func _update_player(delta: float) -> void:
	# Combine mobile joystick + PC WASD fallback
	var move_in := touch_move
	if move_in.length_squared() < 0.01:
		var kx := Input.get_axis("ui_left", "ui_right")
		var ky := Input.get_axis("ui_up", "ui_down")
		move_in = Vector2(kx, ky)
		if move_in.length() > 1.0:
			move_in = move_in.normalized()

	var forward := Vector3(-sin(yaw), 0, -cos(yaw))
	var right := Vector3(cos(yaw), 0, -sin(yaw))
	var dir: Vector3 = (right * move_in.x - forward * move_in.y).normalized() if move_in.length() > 0.05 else Vector3.ZERO
	var speed: float = 3.4 if is_crouching else (8.4 if move_in.y < -0.6 and not is_ads else 5.8)

	player.velocity.x = dir.x * speed
	player.velocity.z = dir.z * speed
	if not player.is_on_floor():
		player.velocity.y -= 20.0 * delta
	elif Input.is_action_just_pressed("ui_accept"):
		player.velocity.y = 7.4

	player.move_and_slide()
	player.rotation.y = lerp_angle(player.rotation.y, yaw, delta * 14.0)

	recoil_pitch = lerpf(recoil_pitch, 0.0, delta * 10.0)
	cam_pivot.position.y = lerpf(cam_pivot.position.y, 1.2 if is_crouching else 1.75, delta * 10.0)
	cam_pivot.rotation.x = clampf(pitch + recoil_pitch, -0.75, 0.85)
	var target_fov: float = WEAPONS[weapon_idx]["ads_fov"] if is_ads else 64.0
	cam.fov = lerpf(cam.fov, target_fov, delta * 12.0)
	var target_z := 1.85 if is_ads else 4.2
	cam.position.z = lerpf(cam.position.z, target_z, delta * 12.0)


func _update_weapons(delta: float) -> void:
	if fire_cd > 0.0:
		fire_cd -= delta
	if reload_timer > 0.0:
		reload_timer -= delta
		if reload_timer <= 0.0:
			var w: Dictionary = WEAPONS[weapon_idx]
			var need: int = w["mag"] - ammo[weapon_idx]
			var take: int = mini(need, reserve[weapon_idx])
			ammo[weapon_idx] += take
			reserve[weapon_idx] -= take
			_update_hud()
		return

	if is_firing and fire_cd <= 0.0:
		_fire_weapon()


func _fire_weapon() -> void:
	var w: Dictionary = WEAPONS[weapon_idx]
	if ammo[weapon_idx] <= 0:
		_start_reload()
		return

	ammo[weapon_idx] -= 1
	fire_cd = w["rate"]
	recoil_pitch += w["recoil"]

	var space := get_world_3d().direct_space_state
	var origin := cam.global_position
	var fwd := -cam.global_transform.basis.z
	var spread: float = w["spread"] * (0.28 if is_ads else 1.0)
	var last_end := origin + fwd * 140.0
	var hit_any := false
	var hit_head := false

	for p in range(w["pellets"]):
		var d: Vector3 = (fwd + Vector3(rng.randf_range(-spread, spread), rng.randf_range(-spread, spread), 0.0)).normalized()
		var q := PhysicsRayQueryParameters3D.create(origin, origin + d * 180.0)
		q.exclude = [player.get_rid()]
		var res: Dictionary = space.intersect_ray(q)
		if not res.is_empty():
			last_end = res["position"]
			var collider = res["collider"]
			for b in bots:
				if b["alive"] and b["node"] == collider:
					var hit_pos: Vector3 = res["position"]
					var is_head: bool = (hit_pos.y - b["node"].global_position.y) > 1.38
					var dmg: float = w["damage"] * (w["hs"] if is_head else 1.0)
					b["hp"] -= dmg
					hit_any = true
					if is_head:
						hit_head = true
					if b["hp"] <= 0.0:
						b["alive"] = false
						b["node"].queue_free()
						alive_count -= 1
						kills += 1
						armor = minf(100.0, armor + 18.0)
						if rng.randf() < 0.4:
							medkits += 1
						if alive_count <= 1:
							_end_match(true)
					break

	_show_tracer(player_weapon_holder.global_position, last_end)
	if hit_any and hit_marker:
		hit_marker.color = Color(1, 0.2, 0.2, 0.95) if hit_head else Color(1, 1, 1, 0.9)
		hit_marker.visible = true
		hit_timer = 0.14
	_update_hud()


func _show_tracer(from_pos: Vector3, to_pos: Vector3) -> void:
	var im := ImmediateMesh.new()
	im.surface_begin(Mesh.PRIMITIVE_LINES)
	im.surface_add_vertex(from_pos)
	im.surface_add_vertex(to_pos)
	im.surface_end()
	tracer_mesh.mesh = im
	tracer_mesh.visible = true
	tracer_timer = 0.045


func _start_reload() -> void:
	if reload_timer > 0.0:
		return
	var w: Dictionary = WEAPONS[weapon_idx]
	if ammo[weapon_idx] >= w["mag"] or reserve[weapon_idx] <= 0:
		return
	reload_timer = 1.4
	_update_hud()


func _use_medkit() -> void:
	if not match_active or medkits <= 0 or hp >= 100.0:
		return
	medkits -= 1
	hp = minf(100.0, hp + 65.0)
	_update_hud()


func _update_bots(delta: float) -> void:
	for b in bots:
		if not b["alive"]:
			continue
		var node: CharacterBody3D = b["node"]
		var to_player: Vector3 = player.global_position - node.global_position
		var dist := Vector2(to_player.x, to_player.z).length()
		var move_target: Vector3 = b["wander"]

		var flat_pos := Vector2(node.global_position.x, node.global_position.z)
		if flat_pos.length() > zone_radius - 3.0:
			move_target = Vector3.ZERO
		elif dist < 52.0:
			node.look_at(Vector3(player.global_position.x, node.global_position.y, player.global_position.z), Vector3.UP)
			var strafe_vec: Vector3 = Vector3(-to_player.z, 0, to_player.x).normalized() * float(b["strafe"])
			if dist > 26.0:
				move_target = player.global_position + strafe_vec * 4.0
			else:
				move_target = node.global_position + strafe_vec * 5.0
			b["fire_t"] -= delta
			if b["fire_t"] <= 0.0 and dist < 44.0:
				b["fire_t"] = rng.randf_range(0.6, 1.3)
				if rng.randf() < 0.48:
					_damage_player(8.5, false)
		else:
			b["wander_t"] -= delta
			if b["wander_t"] <= 0.0:
				b["wander_t"] = rng.randf_range(4.0, 8.0)
				b["wander"] = Vector3(rng.randf_range(-zone_radius * 0.7, zone_radius * 0.7), 0, rng.randf_range(-zone_radius * 0.7, zone_radius * 0.7))

		var d: Vector3 = move_target - node.global_position
		d.y = 0
		if d.length() > 1.2:
			d = d.normalized()
			node.velocity.x = d.x * 4.0
			node.velocity.z = d.z * 4.0
		else:
			node.velocity.x = 0
			node.velocity.z = 0
		node.velocity.y = -5.0 if not node.is_on_floor() else 0.0
		node.move_and_slide()


func _update_zone(delta: float) -> void:
	zone_elapsed += delta
	if zone_elapsed >= zone_delay:
		var t := clampf((zone_elapsed - zone_delay) / 135.0, 0.0, 1.0)
		zone_radius = lerpf(220.0, 10.0, t)
		zone_mesh.scale = Vector3(zone_radius, 1, zone_radius)

	zone_dmg_timer += delta
	if zone_dmg_timer >= 1.0:
		zone_dmg_timer = 0.0
		if Vector2(player.global_position.x, player.global_position.z).length() > zone_radius:
			_damage_player(6.0, true)
		_update_hud()


func _damage_player(amount: float, ignore_armor: bool) -> void:
	if not match_active:
		return
	var rem := amount
	if not ignore_armor and armor > 0.0:
		var abs_amt := minf(armor, rem * 0.45)
		armor -= abs_amt
		rem -= abs_amt
	hp = maxf(0.0, hp - rem)
	if hp <= 0.0:
		_end_match(false)
	_update_hud()


func _end_match(victory: bool) -> void:
	match_active = false
	is_firing = false
	if end_panel:
		end_panel.visible = true
		end_title.text = "BOOYAH! VICTORY" if victory else "ELIMINATED"
		end_title.modulate = Color(1.0, 0.84, 0.25) if victory else Color(1.0, 0.32, 0.28)


# ---------------- Mobile Touch Input & HUD ----------------

func _input(event: InputEvent) -> void:
	if not match_active:
		return
	var vp_w := get_viewport().get_visible_rect().size.x
	if event is InputEventScreenTouch:
		if event.pressed:
			if event.position.x < vp_w * 0.38 and joy_touch_id == -1:
				joy_touch_id = event.index
				joy_center = event.position
			elif event.position.x >= vp_w * 0.42 and look_touch_id == -1:
				look_touch_id = event.index
		else:
			if event.index == joy_touch_id:
				joy_touch_id = -1
				touch_move = Vector2.ZERO
				if joy_knob:
					joy_knob.position = Vector2(55, 55)
			elif event.index == look_touch_id:
				look_touch_id = -1
	elif event is InputEventScreenDrag:
		if event.index == joy_touch_id:
			var delta_v: Vector2 = (event.position - joy_center).limit_length(joy_radius)
			touch_move = delta_v / joy_radius
			if joy_knob:
				joy_knob.position = Vector2(55, 55) + delta_v * 0.55
		elif event.index == look_touch_id:
			yaw -= event.relative.x * 0.0045
			pitch = clampf(pitch - event.relative.y * 0.0038, -0.72, 0.82)


func _build_hud() -> void:
	var layer := CanvasLayer.new()
	add_child(layer)
	var root := Control.new()
	root.set_anchors_preset(Control.PRESET_FULL_RECT)
	root.mouse_filter = Control.MOUSE_FILTER_IGNORE
	layer.add_child(root)

	# Crosshair + Hitmarker
	var ch := ColorRect.new()
	ch.color = Color(1, 1, 1, 0.85)
	ch.size = Vector2(6, 6)
	ch.set_anchors_preset(Control.PRESET_CENTER)
	ch.position = Vector2(-3, -3)
	ch.mouse_filter = Control.MOUSE_FILTER_IGNORE
	root.add_child(ch)

	hit_marker = ColorRect.new()
	hit_marker.color = Color(1, 0.2, 0.2, 0.95)
	hit_marker.size = Vector2(22, 22)
	hit_marker.set_anchors_preset(Control.PRESET_CENTER)
	hit_marker.position = Vector2(-11, -11)
	hit_marker.visible = false
	hit_marker.mouse_filter = Control.MOUSE_FILTER_IGNORE
	root.add_child(hit_marker)

	# Top Stats
	alive_label = _make_label(root, "ALIVE  21", Vector2(-175, 16), 22, Color.WHITE, Control.PRESET_TOP_RIGHT)
	kills_label = _make_label(root, "KILLS  0", Vector2(-175, 46), 22, Color(1.0, 0.88, 0.28), Control.PRESET_TOP_RIGHT)
	zone_label = _make_label(root, "ZONE  24s", Vector2(-85, 16), 22, Color(0.95, 0.98, 1.0), Control.PRESET_CENTER_TOP)

	# Bottom HP & Armor bars
	var hp_bg := ColorRect.new()
	hp_bg.color = Color(0, 0, 0, 0.55)
	hp_bg.size = Vector2(300, 18)
	hp_bg.set_anchors_preset(Control.PRESET_CENTER_BOTTOM)
	hp_bg.position = Vector2(-150, -34)
	root.add_child(hp_bg)
	hp_bar = ColorRect.new()
	hp_bar.color = Color(0.22, 0.88, 0.38)
	hp_bar.size = Vector2(296, 14)
	hp_bar.position = Vector2(2, 2)
	hp_bg.add_child(hp_bar)

	var ar_bg := ColorRect.new()
	ar_bg.color = Color(0, 0, 0, 0.55)
	ar_bg.size = Vector2(300, 10)
	ar_bg.set_anchors_preset(Control.PRESET_CENTER_BOTTOM)
	ar_bg.position = Vector2(-150, -48)
	root.add_child(ar_bg)
	armor_bar = ColorRect.new()
	armor_bar.color = Color(0.28, 0.65, 1.0)
	armor_bar.size = Vector2(296, 6)
	armor_bar.position = Vector2(2, 2)
	ar_bg.add_child(armor_bar)

	weapon_label = _make_label(root, "AK-Angkor AR  30/150", Vector2(-130, -82), 18, Color.WHITE, Control.PRESET_CENTER_BOTTOM)

	# Left Virtual Joystick visual
	var joy_bg := ColorRect.new()
	joy_bg.color = Color(1, 1, 1, 0.14)
	joy_bg.size = Vector2(160, 160)
	joy_bg.set_anchors_preset(Control.PRESET_BOTTOM_LEFT)
	joy_bg.position = Vector2(44, -200)
	joy_bg.mouse_filter = Control.MOUSE_FILTER_IGNORE
	root.add_child(joy_bg)
	joy_knob = ColorRect.new()
	joy_knob.color = Color(1, 1, 1, 0.52)
	joy_knob.size = Vector2(50, 50)
	joy_knob.position = Vector2(55, 55)
	joy_knob.mouse_filter = Control.MOUSE_FILTER_IGNORE
	joy_bg.add_child(joy_knob)

	# Right Action Buttons
	var fire_btn := _make_btn(root, "FIRE", Vector2(-140, -155), Vector2(115, 115), Color(0.95, 0.25, 0.18), Control.PRESET_BOTTOM_RIGHT)
	fire_btn.button_down.connect(func(): is_firing = true)
	fire_btn.button_up.connect(func(): is_firing = false)

	var ads_btn := _make_btn(root, "SCOPE", Vector2(-245, -210), Vector2(88, 66), Color(0.2, 0.2, 0.24), Control.PRESET_BOTTOM_RIGHT)
	ads_btn.pressed.connect(func(): is_ads = not is_ads)

	var jump_btn := _make_btn(root, "JUMP", Vector2(-245, -120), Vector2(88, 66), Color(0.2, 0.2, 0.24), Control.PRESET_BOTTOM_RIGHT)
	jump_btn.pressed.connect(func():
		if player.is_on_floor():
			player.velocity.y = 7.4
	)

	var crouch_btn := _make_btn(root, "CROUCH", Vector2(-140, -240), Vector2(105, 54), Color(0.2, 0.2, 0.24), Control.PRESET_BOTTOM_RIGHT)
	crouch_btn.pressed.connect(func(): is_crouching = not is_crouching)

	var rel_btn := _make_btn(root, "RELOAD", Vector2(-345, -120), Vector2(88, 54), Color(0.26, 0.26, 0.30), Control.PRESET_BOTTOM_RIGHT)
	rel_btn.pressed.connect(_start_reload)

	var gun_btn := _make_btn(root, "GUN", Vector2(-345, -195), Vector2(88, 54), Color(0.86, 0.60, 0.15), Control.PRESET_BOTTOM_RIGHT)
	gun_btn.pressed.connect(func():
		weapon_idx = (weapon_idx + 1) % WEAPONS.size()
		reload_timer = 0.0
		_refresh_player_weapon_mesh()
		_update_hud()
	)

	med_btn = _make_btn(root, "MED (2)", Vector2(44, -270), Vector2(115, 48), Color(0.18, 0.68, 0.34), Control.PRESET_BOTTOM_LEFT)
	med_btn.pressed.connect(_use_medkit)

	# Victory / Defeat overlay
	end_panel = ColorRect.new()
	end_panel.color = Color(0, 0, 0, 0.8)
	end_panel.set_anchors_preset(Control.PRESET_FULL_RECT)
	end_panel.visible = false
	root.add_child(end_panel)
	end_title = _make_label(end_panel, "BOOYAH! VICTORY", Vector2(-220, -60), 46, Color(1, 0.84, 0.25), Control.PRESET_CENTER)
	var replay := _make_btn(end_panel, "PLAY AGAIN", Vector2(-110, 30), Vector2(220, 64), Color(0.95, 0.56, 0.12), Control.PRESET_CENTER)
	replay.pressed.connect(func(): get_tree().reload_current_scene())


func _make_label(parent: Node, txt: String, pos: Vector2, fsize: int, col: Color, preset: int) -> Label:
	var l := Label.new()
	l.text = txt
	l.add_theme_font_size_override("font_size", fsize)
	l.add_theme_color_override("font_color", col)
	l.add_theme_color_override("font_shadow_color", Color(0, 0, 0, 0.85))
	l.add_theme_constant_override("shadow_offset_x", 2)
	l.add_theme_constant_override("shadow_offset_y", 2)
	l.set_anchors_preset(preset)
	l.position = pos
	parent.add_child(l)
	return l


func _make_btn(parent: Node, txt: String, pos: Vector2, sz: Vector2, col: Color, preset: int) -> Button:
	var b := Button.new()
	b.text = txt
	b.custom_minimum_size = sz
	b.size = sz
	b.set_anchors_preset(preset)
	b.position = pos
	var sb := StyleBoxFlat.new()
	sb.bg_color = Color(col.r, col.g, col.b, 0.86)
	sb.corner_radius_top_left = 12
	sb.corner_radius_top_right = 12
	sb.corner_radius_bottom_left = 12
	sb.corner_radius_bottom_right = 12
	sb.border_width_left = 2
	sb.border_width_top = 2
	sb.border_width_right = 2
	sb.border_width_bottom = 2
	sb.border_color = Color(1, 1, 1, 0.35)
	b.add_theme_stylebox_override("normal", sb)
	b.add_theme_stylebox_override("hover", sb)
	var sb_p: StyleBoxFlat = sb.duplicate()
	sb_p.bg_color = Color(col.r * 0.75, col.g * 0.75, col.b * 0.75, 0.96)
	b.add_theme_stylebox_override("pressed", sb_p)
	b.add_theme_color_override("font_color", Color.WHITE)
	b.add_theme_font_size_override("font_size", 18)
	parent.add_child(b)
	return b


func _update_hud() -> void:
	if alive_label:
		alive_label.text = "ALIVE  %d" % alive_count
	if kills_label:
		kills_label.text = "KILLS  %d" % kills
	if zone_label:
		if zone_elapsed < zone_delay:
			zone_label.text = "ZONE  %ds" % ceili(zone_delay - zone_elapsed)
			zone_label.modulate = Color(0.62, 0.84, 1.0)
		else:
			zone_label.text = "ZONE SHRINKING!"
			zone_label.modulate = Color(1.0, 0.42, 0.34)
	if weapon_label:
		var w: Dictionary = WEAPONS[weapon_idx]
		var st: String = "RELOADING..." if reload_timer > 0.0 else "%d / %d" % [ammo[weapon_idx], reserve[weapon_idx]]
		weapon_label.text = "%s   %s" % [w["name"], st]
	if hp_bar:
		hp_bar.size.x = 296.0 * (hp / 100.0)
	if armor_bar:
		armor_bar.size.x = 296.0 * (armor / 100.0)
	if med_btn:
		med_btn.text = "MED (%d)" % medkits
