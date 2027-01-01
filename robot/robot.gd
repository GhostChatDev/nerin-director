extends RefCounted
## Nerin Director's robot. It goes into the room you name and plays it with the test player of the game, to test it or to film it.
## The game says how a room begins:   func enter_room(n: int) -> void   in the script of its main scene. 1 is the first room. After the call that room is played.
## The test player is tests/bot.gd. A room that needs hands of its own has tests/bot_<n>.gd (tests/bot_4.gd for room 4).
## It is only for the maker: nothing in the game calls it.

const WAIT: int = 900                  # steps after which it is filmed all the same, with nobody near
const DRAWN: int = 10                  # steps until the new room is on the screen: before that a film begins with an empty picture
const MET: int = 150                   # steps beside a foe that never warns
const NEAR: float = 5.0                # so many heroes away counts as near (3D: metres)
const STILL: float = 3.0               # so near he stands still and lets the foe strike
const STAND: int = 240                 # and so many steps long, when that foe never warns
const STRUCK: int = 72                 # so long after its warning he plays on: by then it has struck, and one film of 12 cells is full


## Starts room n and lets the test player play it. "" when it went well, else what is missing.
static func play(game: Node, n: int) -> String:
	var first: bool = n == 1 and not game.has_method("enter_room")        # the first room is what a new game starts with
	if not first and not game.has_method("enter_room"):
		return _no("%s has no func enter_room(n: int): it has to start room n at once" % game.get_script().resource_path)
	var file: String = "res://tests/bot_%d.gd" % n
	if not ResourceLoader.exists(file):
		file = "res://tests/bot.gd"
	if not ResourceLoader.exists(file):
		return _no("there is no test player: tests/bot.gd")
	if first:
		game.call("start")
	else:
		game.call("enter_room", n)
	if over(game) != "":
		return _no("enter_room(%d) did not start the room: the game says %s" % [n, over(game)])
	var script: GDScript = load(file)
	var made: Array = script.get_script_method_list().filter(func(m: Dictionary) -> bool: return m.name == "_init")
	var whole: bool = not made.is_empty() and not made[0].args.is_empty() and made[0].args[0]["class_name"] == "GameMain"      # the 3D one looks at the game, the others at the room
	var bot: RefCounted = script.new(game if whole else game.get("room"))
	game.set_meta("nerin_bot", bot)      # the hero only borrows it
	game.remove_meta("nerin_met")
	game.set_meta("nerin_from", Engine.get_physics_frames())
	if hero(game) == null:
		return _no("room %d has no hero" % n)
	game.remove_meta("nerin_still")
	game.remove_meta("nerin_warned")
	hero(game).set("control", Callable(bot, "think"))
	return ""


## Called after play(): near the first foe he stands and does nothing for a while, so that a film shows how that foe warns and strikes.
static func stand(game: Node) -> void:
	var bot: RefCounted = game.get_meta("nerin_bot")
	hero(game).set("control", func() -> Variant: return _hands(game, bot))


static func _hands(game: Node, bot: RefCounted) -> Variant:
	var now: int = Engine.get_physics_frames()
	if not game.has_meta("nerin_still") and _close(game, STILL).size() > 0:
		game.set_meta("nerin_still", now)
	if not game.has_meta("nerin_warned") and _close(game, NEAR).any(_warns):
		game.set_meta("nerin_warned", now)
	if now - int(game.get_meta("nerin_still", -STAND)) >= STAND or now - int(game.get_meta("nerin_warned", now)) >= STRUCK:
		return bot.call("think")
	return 0 if hero(game) is Node2D else {"way": Vector2.ZERO, "jump": false, "cut": false, "dash": false}


static func _no(why: String) -> String:
	push_error("Nerin Director's robot: " + why)
	return why


## The one who is played, or null: many games take a hero away when he is lost.
static func hero(game: Node) -> Node:
	var room: Variant = game.get("room")
	var who: Variant = room.get("hero") if is_instance_valid(room) and room is Node else game.get("hero")
	return who if is_instance_valid(who) else null


static func place(game: Node) -> String:
	var who: Node = hero(game)
	return str(who.get("position").round()) if who != null else "nowhere, he is gone"


## "" while it is played, else how it ended: won, lost, title ...
static func over(game: Node) -> String:
	var mode: Variant = game.get("mode")
	if mode is int:
		mode = str(game.get_script().get_script_constant_map()["Mode"].find_key(mode)).to_lower()
	return "" if mode == "play" else str(mode)


static func foes(game: Node) -> Array:
	var room: Variant = game.get("room")
	var list: Variant = room.get("foes") if is_instance_valid(room) and room is Node else game.get_tree().get_nodes_in_group("foes")
	return list.filter(func(f: Variant) -> bool: return is_instance_valid(f) and not f.is_queued_for_deletion()) if list is Array else []


## Time to film: a foe near by lifts its arm; or it is near and does not for a while, or the room is over, or nobody came for a while.
static func ready(game: Node) -> bool:
	var steps: int = Engine.get_physics_frames() - int(game.get_meta("nerin_from", 0))
	if steps < DRAWN:
		return false
	if over(game) != "" or steps > WAIT:
		return true
	var me: Node = hero(game)
	if me == null:
		return true
	var close: Array = _close(game, NEAR)
	if close.any(_warns):
		return true
	if close.is_empty():
		return false
	if not game.has_meta("nerin_met"):
		game.set_meta("nerin_met", steps)
	return steps - int(game.get_meta("nerin_met")) > MET


static func _warns(f: Node) -> bool:
	return str(f.get("st")) == "warn" or str(f.get("state")) == "lift"


static func _close(game: Node, how: float) -> Array:
	var me: Node = hero(game)
	if me == null:
		return []
	var far: float = how * (me.get("size").y if me is Node2D and me.get("size") is Vector2i or me.get("size") is Vector2 else 1.0)
	return foes(game).filter(func(f: Node) -> bool: return f.get("position").distance_to(me.get("position")) < far)


## Time to film a blow of the hero: he strikes, and a foe is near enough to be hit. True too when nothing of that kind came.
static func strikes(game: Node) -> bool:
	var steps: int = Engine.get_physics_frames() - int(game.get_meta("nerin_from", 0))
	if over(game) != "" or steps > WAIT or hero(game) == null:
		return steps > DRAWN
	return steps > DRAWN and (str(hero(game).get("st")) == "attack" or str(hero(game).get("state")) == "blow") and not _close(game, STILL).is_empty()


## Turns the camera of a 3D game so that hero and nearest foe stand side by side. Otherwise the hero hides the blow.
static func side(game: Node) -> void:
	var me: Node = hero(game)
	var list: Array = foes(game)
	if not me is Node3D or list.is_empty() or not ResourceLoader.exists("res://game/camera.gd"):
		return
	list.sort_custom(func(a: Node, b: Node) -> bool: return a.get("position").distance_to(me.get("position")) < b.get("position").distance_to(me.get("position")))
	var to: Vector3 = list[0].get("position") - me.get("position")
	load("res://game/camera.gd").set("yaw", atan2(to.x, to.z) + PI / 2)


## What this room looks like at its start. Two rooms that say the same are the same room.
static func looks(game: Node) -> String:
	var room: Variant = game.get("room")
	var out: Array = [hero(game).get("position"), room.get("goal") if is_instance_valid(room) and room is Node else game.get("light")]
	for f: Node in foes(game):
		out.append([f.get("position"), f.get("hp"), f.get_script().resource_path])
	return var_to_str(out)
