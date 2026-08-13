import greenfoot.*;
public class enemyT extends Actor {
    World world = getWorld();
    GreenfootImage tombstone = new GreenfootImage("tombstone.png");
    static boolean deadWorld1 = false; //public static only for world1
    int b = 1;
    public static boolean inSight = false;
    public void act() {
        if (isTouching(Zee.class) && Zee.stabbing == true){
            tombstone.scale(60, 60);
            setImage(tombstone);
            Zee.stabbing = false;
            deadWorld1 = true;
        }
    }

    public enemyT() {
        GreenfootImage image = getImage(); 
        image.scale(80, 60);
        deadWorld1 = false;
    }
}
