extends SceneTree
## Nerin Director's robot plays EVERY room of the plan, one after the other, and has to get through each. Red: a room that cannot be finished, that is not
## there, or that is the same room twice. How a room begins and who plays it: nerin/robot.gd. Fix the game or teach the test player, never this file.

const ROOMS: int = 1                   # from the plan; the Director writes it
const LIMIT: int = 60 * 180            # steps that one room may take

var _robot: GDScript = load("res://nerin/robot.gd")
var _bad: int = 0


func _initialize() -> void:
	_run.call_deferred()


func _check(ok: bool, what: String) -> void:
	print(("PASS: " if ok else "FAIL: ") + what)
	_bad += int(not ok)


func _run() -> void:
	var file: String = ProjectSettings.get_setting("application/run/main_scene")
	var game: Node = load(file).instantiate()
	if game.get("settings_file") is String:                     # a player's own settings stay as they are
		game.set("settings_file", "user://nerin_robot.cfg")
	if game.get("no_stop") is bool:                             # a test runs faster than time
		game.set("no_stop", true)
	root.add_child(game)
	for i in 40:
		await physics_frame
	var seen: Dictionary = {}
	for n in range(1, ROOMS + 1):
		await _room(game, n, seen)
	game.queue_free()
	for i in 10:
		await process_frame
	print("RESULT: PASS (%d rooms)" % ROOMS if _bad == 0 else "RESULT: FAIL (%d failed)" % _bad)
	quit(int(_bad > 0))


func _room(game: Node, n: int, seen: Dictionary) -> void:
	var why: String = _robot.play(game, n)
	if why != "":
		_check(false, "room %d: %s" % [n, why])
		return
	var looks: String = _robot.looks(game)
	_check(not seen.has(looks), "room %d is a room of its own%s" % [n, ", not room %d again" % seen[looks] if seen.has(looks) else ""])
	seen[looks] = n
	var steps: int = 0
	while steps < LIMIT and _robot.over(game) == "":
		await physics_frame
		steps += 1
	var end: String = _robot.over(game)
	_check(end == "won", "room %d: the robot gets through it (%s after %.0f s, at %s)" % [n, end if end != "" else "still playing", steps / 60.0, _robot.hero(game).get("position").round()])
	for i in 60:                                                # the end is seen, then the next room
		await physics_frame
