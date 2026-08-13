import greenfoot.*;
public class enemy22 extends Actor {
    boolean deadLevel1 = false;
    GreenfootImage tombstone = new GreenfootImage("tombstone.png");
    int l1direction = 1;
    GreenfootSound alertS = new GreenfootSound("mgs.mp3");
    alert alert = new alert();
    private int alertTimer = 60;
    boolean alertTimeUp = false;
    int speed = 2;
    boolean inSight = false;
    public void act() {
        //move if not dead, turn back and forth and the end of each hallway
        if(deadLevel1 == false){
            move(speed); 
            if (getRotation() == 90) {
                l1direction = 0;
            }
            if (getRotation() == 270) {
                l1direction = 1;
            }
            if(isTouching(Wall.class)) {
                turn(180);
            }
        }
        
        //Enemy dies when he gets stabbed
        if (isTouching(Zee.class) && Zee.stabbing == true) {
            tombstone.scale(60, 60);
            setImage(tombstone);
            Zee.stabbing = false;
            deadLevel1 = true;
            setRotation(0);
            move(0);
        }
        
        //Areas where Zee cannot enter where the enemy can see
        if (deadLevel1 == false && Zee.zeey < getY() && Zee.zeex > 175 && Zee.zeex < 300 && l1direction == 1) {
            alertS.play(); // Alert sound
            speed = 0;
            getWorld().addObject(alert, getX(), getY() - 80);
            inSight = true;
        }
        if (deadLevel1 == false && Zee.zeey > getY() && Zee.zeex > 175 && Zee.zeex < 300 && l1direction == 0) {
            alertS.play(); // Alert sound
            speed = 0;
            inSight = true;
            getWorld().addObject(alert, getX(), getY() - 80);
        }
        
        //If enemy sees you, give Zee some time to kill enemy before gameover
        if (inSight == true) {
            if ( alertTimer > 0) {
                alertTimer--;
                if (alertTimer == 0) alertTimeUp = true;
            }
            if   (deadLevel1 == false && alertTimeUp == true){
                Greenfoot.setWorld(new Level2());
            }
        }
        
        
        // if enemy dies, remove alert
        if (deadLevel1 == true) {
            inSight = false;
            getWorld().removeObject(alert);
        }
    }

    public enemy22() {
        GreenfootImage image = getImage(); 
        image.scale(80, 60);
        turn(-90); // enemy starts face up
    }
}
